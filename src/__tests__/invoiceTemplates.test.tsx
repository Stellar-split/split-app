import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import InvoiceEditor from '../components/InvoiceEditor';
import type { InvoiceTemplate } from '../types/invoice';

describe('invoice template management', () => {
  it('creates a new invoice template', () => {
    const onCreate = jest.fn();
    render(<InvoiceEditor onCreateTemplate={onCreate} />);

    fireEvent.click(screen.getByRole('button', { name: /new template/i }));
    fireEvent.change(screen.getByLabelText(/template name/i), {
      target: { value: 'Standard' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save template/i }));

    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Standard' })
    );
  });

  it('selects an existing template', () => {
    const templates: InvoiceTemplate[] = [
      { id: 't1', name: 'Standard', isDefault: true },
      { id: 't2', name: 'Minimal', isDefault: false },
    ];
    const onSelect = jest.fn();
    render(
      <InvoiceEditor templates={templates} onSelectTemplate={onSelect} />
    );

    fireEvent.change(screen.getByLabelText(/template/i), {
      target: { value: 't2' },
    });

    expect(onSelect).toHaveBeenCalledWith('t2');
  });

  it('customizes the selected template', () => {
    const templates: InvoiceTemplate[] = [
      { id: 't1', name: 'Standard', isDefault: true },
    ];
    const onUpdate = jest.fn();
    render(
      <InvoiceEditor
        templates={templates}
        selectedTemplateId="t1"
        onUpdateTemplate={onUpdate}
      />
    );

    fireEvent.change(screen.getByLabelText(/accent color/i), {
      target: { value: '#ff0000' },
    });

    expect(onUpdate).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({ accentColor: '#ff0000' })
    );
  });

  it('marks a template as the default', () => {
    const templates: InvoiceTemplate[] = [
      { id: 't1', name: 'Standard', isDefault: false },
    ];
    const onSetDefault = jest.fn();
    render(
      <InvoiceEditor
        templates={templates}
        selectedTemplateId="t1"
        onSetDefaultTemplate={onSetDefault}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /set as default/i }));

    expect(onSetDefault).toHaveBeenCalledWith('t1');
  });

  it('uses the default template when none is selected', () => {
    const templates: InvoiceTemplate[] = [
      { id: 't1', name: 'Standard', isDefault: true },
      { id: 't2', name: 'Minimal', isDefault: false },
    ];
    render(<InvoiceEditor templates={templates} />);

    expect(screen.getByLabelText(/template/i)).toHaveValue('t1');
  });

  it('renders the template customization controls', () => {
    const templates: InvoiceTemplate[] = [
      { id: 't1', name: 'Standard', isDefault: true },
    ];
    render(
      <InvoiceEditor templates={templates} selectedTemplateId="t1" />
    );

    expect(screen.getByLabelText(/accent color/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/template name/i)).toBeInTheDocument();
  });
});
