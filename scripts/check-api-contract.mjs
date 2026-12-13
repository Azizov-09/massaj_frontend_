import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// Read-only contract inspection. No authentication, cookies or mutations are used.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceUrl = 'https://209.97.191.118/api/docs-json';
const fileIndex = process.argv.indexOf('--file');
let spec;
try {
  if (fileIndex !== -1) {
    const filename = process.argv[fileIndex + 1];
    if (!filename) throw new Error('--file requires an OpenAPI JSON file.');
    spec = JSON.parse(fs.readFileSync(path.resolve(filename), 'utf8'));
  } else {
    const response = await fetch(sourceUrl, {
      signal: AbortSignal.timeout(30_000),
      headers: { Accept: 'application/json' },
      redirect: 'error',
    });
    if (!response.ok) throw new Error(`OpenAPI HTTP ${response.status}`);
    spec = await response.json();
  }
  if (!spec?.paths || !spec?.components?.schemas) {
    throw new Error('The document is missing OpenAPI paths or component schemas.');
  }
} catch (error) {
  console.error(`BLOCKED: Could not read the contract: ${error.message}${error.cause?.code ? ` (${error.cause.code})` : ''}`);
  process.exit(1);
}

const configPath = ts.findConfigFile(root, ts.sys.fileExists, 'tsconfig.json');
const config = ts.readConfigFile(configPath, ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
const program = ts.createProgram(parsed.fileNames, parsed.options);
const checker = program.getTypeChecker();
const errors = [];
const limitations = new Set();
const operations = new Map();
const verbs = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);
const schemas = spec.components.schemas;

function normalizedRoute(route) {
  return route.replace(/\{[^}]+\}/g, '{}').replace(/\/$/, '');
}

function resolveSchema(schema) {
  return schema?.$ref ? schemas[schema.$ref.split('/').at(-1)] : schema;
}

function stringValue(node) {
  return node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    ? node.text
    : undefined;
}

// The versioned workflow paths are declared once by the release configuration.
const releaseText = fs.readFileSync(path.join(root, 'src/config/release-config.ts'), 'utf8');
const releaseSource = ts.createSourceFile('release-config.ts', releaseText, ts.ScriptTarget.Latest, true);
const workflowRoutes = {};
function findRoutes(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(releaseSource) === 'releaseRoutes' && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
    for (const entry of node.initializer.properties) {
      if (ts.isPropertyAssignment(entry)) {
        workflowRoutes[entry.name.getText(releaseSource).replace(/^['"]|['"]$/g, '')] = stringValue(entry.initializer);
      }
    }
  }
  ts.forEachChild(node, findRoutes);
}
findRoutes(releaseSource);

function routeValue(node) {
  const literal = stringValue(node);
  if (literal !== undefined) return literal;
  if (node && ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map((span) => `{id}${span.literal.text}`).join('');
  }
  if (node && ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'route') {
    return workflowRoutes[stringValue(node.arguments[0])];
  }
  return undefined;
}

function literalValues(type) {
  const members = type.isUnion() ? type.types : [type];
  return members.filter((item) => item.isStringLiteral()).map((item) => item.value);
}

function validateProperties(node, expected, required, label) {
  if (!node) {
    if (required.length) errors.push(`${label}: missing request body (${required.join(', ')}).`);
    return;
  }
  const type = checker.getNonNullableType(checker.getTypeAtLocation(node));
  if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) {
    limitations.add(`${label}: any/unknown payload cannot be validated statically.`);
    return;
  }
  const properties = checker.getPropertiesOfType(type);
  if (checker.getIndexTypeOfType(type, ts.IndexKind.String)) {
    limitations.add(`${label}: dynamic Record payload cannot be validated statically.`);
    return;
  }
  if (ts.isObjectLiteralExpression(node) && node.properties.some((property) => {
    if (!ts.isSpreadAssignment(property)) return false;
    const spreadType = checker.getNonNullableType(checker.getTypeAtLocation(property.expression));
    return Boolean(spreadType.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) || Boolean(checker.getIndexTypeOfType(spreadType, ts.IndexKind.String));
  })) {
    limitations.add(`${label}: dynamic spread payload cannot be validated statically.`);
    return;
  }
  const names = new Set(properties.map((property) => property.name));
  for (const name of required) {
    if (!names.has(name)) errors.push(`${label}: missing required field ${name}.`);
    else if (properties.find((property) => property.name === name).flags & ts.SymbolFlags.Optional) {
      errors.push(`${label}: required field ${name} is optional in the frontend type.`);
    }
  }
  for (const property of properties) {
    const schema = resolveSchema(expected[property.name]);
    if (!schema) {
      errors.push(`${label}: field ${property.name} is not declared by OpenAPI.`);
      continue;
    }
    const propertyType = checker.getTypeOfSymbolAtLocation(property, node);
    const members = propertyType.isUnion() ? propertyType.types : [propertyType];
    const meaningfulMembers = members.filter((member) => !(member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Never)));
    const primitiveFlag = { string: ts.TypeFlags.StringLike, number: ts.TypeFlags.NumberLike, integer: ts.TypeFlags.NumberLike, boolean: ts.TypeFlags.BooleanLike }[schema.type];
    if (primitiveFlag && meaningfulMembers.some((member) => !(member.flags & primitiveFlag))) {
      errors.push(`${label}.${property.name}: frontend type ${checker.typeToString(propertyType)} is incompatible with OpenAPI ${schema.type}.`);
    }
    if (schema.enum) {
      const invalid = literalValues(propertyType).filter((value) => !schema.enum.includes(value));
      if (invalid.length) errors.push(`${label}.${property.name}: unsupported enum ${invalid.join(', ')}.`);
    }
    if (schema.type === 'object' && !schema.properties && schema.nullable) {
      limitations.add('Nullable scalar DTO fields are documented as object; scalar type compatibility cannot be proven.');
    }
  }
}

function inspect(method, route, bodyNode, queryNode, source, node) {
  if (!route?.startsWith('/')) {
    errors.push(`${path.relative(root, source.fileName)}: unresolved API route.`);
    return;
  }
  const fullRoute = `/api/v1${route}`;
  const found = Object.keys(spec.paths).find((candidate) => normalizedRoute(candidate) === normalizedRoute(fullRoute));
  const operation = found && spec.paths[found][method];
  const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const label = `${method.toUpperCase()} ${fullRoute} (${path.relative(root, source.fileName).replaceAll('\\', '/')}:${line})`;
  if (!operation) {
    errors.push(`${label}: endpoint/method missing in production OpenAPI.`);
    return;
  }
  operations.set(`${method.toUpperCase()} ${found}`, true);
  const bodySchema = resolveSchema(operation.requestBody?.content?.['application/json']?.schema);
  if (bodySchema?.properties) validateProperties(bodyNode, bodySchema.properties, bodySchema.required ?? [], label);
  if (queryNode) {
    const query = Object.fromEntries((operation.parameters ?? []).filter((item) => item.in === 'query').map((item) => [item.name, item.schema]));
    validateProperties(queryNode, query, [], `${label} query`);
  }
}

for (const source of program.getSourceFiles()) {
  const relative = path.relative(root, source.fileName).replaceAll('\\', '/');
  if (!relative.startsWith('src/services/api/') || /\.(test|spec)\.tsx?$/.test(relative) || /\/(client|pagination)\.ts$/.test(relative)) continue;
  function visit(node) {
    if (ts.isCallExpression(node)) {
      if (ts.isPropertyAccessExpression(node.expression) && verbs.has(node.expression.name.text) && node.expression.expression.getText(source) === 'this.client') {
        const method = node.expression.name.text;
        inspect(method, routeValue(node.arguments[0]), method === 'get' ? undefined : node.arguments[1], method === 'get' ? node.arguments[1] : undefined, source, node);
      } else if (ts.isIdentifier(node.expression) && ['getAllPages', 'getPaginatedPage'].includes(node.expression.text)) {
        inspect('get', routeValue(node.arguments[1]), undefined, node.arguments[2], source, node);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

// Refresh deliberately bypasses request() to prevent a recursive refresh interceptor.
if (!spec.paths['/api/v1/auth/refresh']?.post) errors.push('POST /api/v1/auth/refresh is missing.');
else operations.set('POST /api/v1/auth/refresh', true);

for (const [name, schema] of Object.entries(schemas)) {
  if (schema.type !== 'object' || !schema.properties) continue;
  if (Object.values(schema.properties).some((property) => property.allOf?.some((entry) => entry.$ref === '#/components/schemas/Object'))) {
    limitations.add(`${name}: primitive values use an imprecise Object reference.`);
  }
}
const productionOperationCount = Object.values(spec.paths).reduce((total, item) => total + Object.keys(item).filter((key) => verbs.has(key)).length, 0);
const responseSchemas = Object.values(spec.paths).flatMap((item) => Object.entries(item).filter(([key]) => verbs.has(key)).map(([, operation]) => operation)).filter((operation) => Object.entries(operation.responses ?? {}).some(([status, response]) => /^2/.test(status) && response.content)).length;
if (responseSchemas < productionOperationCount) limitations.add(`${productionOperationCount - responseSchemas}/${productionOperationCount} operations lack success response schemas; runtime response shapes, pagination envelopes and financial snapshots need authenticated integration tests.`);
limitations.add('Swagger bearer security does not describe allowed roles; RBAC and IDOR require authenticated role-specific tests.');
limitations.add('page/limit parameters use Object references; numeric pagination constraints are only partially documented.');

console.log(`Contract source: ${fileIndex === -1 ? `${sourceUrl} (live, TLS validation enabled)` : 'local OpenAPI file (offline)'}`);
console.log(`Production: ${Object.keys(spec.paths).length} paths, ${productionOperationCount} operations, ${Object.keys(schemas).length} schemas.`);
console.log(`Frontend: ${operations.size} unique endpoint/method pairs matched.`);
if (process.argv.includes('--list')) console.log([...operations.keys()].sort().join('\n'));
for (const limitation of limitations) console.log(`LIMITATION: ${limitation}`);
for (const error of errors) console.error(`FAIL: ${error}`);
console.log(errors.length ? `FAIL: ${errors.length} contract mismatches.` : 'PASS: checked frontend paths, methods, request fields and query names match the published contract.');
console.log('Not tested: authenticated responses, cookie forwarding, role authorization, or production mutations.');
process.exitCode = errors.length ? 1 : 0;
