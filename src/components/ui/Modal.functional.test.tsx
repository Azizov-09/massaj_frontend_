import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { Modal } from './Modal';

describe('nested modal keyboard behavior', () => {
  it('closes only the top dialog on Escape', () => {
    const closeParent = vi.fn();
    const closeChild = vi.fn();
    function Example() {
      const [childOpen, setChildOpen] = useState(false);
      return <Modal isOpen onClose={closeParent} title="Bola kartasi">
        <button onClick={() => setChildOpen(true)}>Seans qo‘shish</button>
        <Modal isOpen={childOpen} onClose={closeChild} title="Seanslar">
          <input aria-label="Seans soni" />
        </Modal>
      </Modal>;
    }
    render(<Example />);
    fireEvent.click(screen.getByRole('button', { name: 'Seans qo‘shish' }));
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(closeChild).toHaveBeenCalledTimes(1);
    expect(closeParent).not.toHaveBeenCalled();
  });
});
