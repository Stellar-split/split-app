import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { CustomReportBuilder } from '../components/CustomReportBuilder';

describe('CustomReportBuilder', () => {
  it('renders the builder with a component palette', () => {
    render(<CustomReportBuilder />);
    expect(screen.getByTestId('custom-report-builder')).toBeInTheDocument();
    expect(screen.getByTestId('component-palette')).toBeInTheDocument();
    expect(screen.getByTestId('add-heading')).toBeInTheDocument();
    expect(screen.getByTestId('add-text')).toBeInTheDocument();
    expect(screen.getByTestId('add-metric')).toBeInTheDocument();
    expect(screen.getByTestId('add-chart')).toBeInTheDocument();
    expect(screen.getByTestId('add-table')).toBeInTheDocument();
  });

  it('adds a component to the canvas when selected', () => {
    render(<CustomReportBuilder />);
    fireEvent.click(screen.getByTestId('add-heading'));
    expect(screen.getByTestId('report-canvas')).toHaveTextContent('Section Heading');
  });

  it('renders a live preview of added components', () => {
    render(<CustomReportBuilder />);
    fireEvent.click(screen.getByTestId('add-text'));
    expect(screen.getByTestId('report-preview')).toHaveTextContent(
      'Enter report text here.',
    );
  });

  it('removes a component from the canvas', () => {
    render(<CustomReportBuilder />);
    fireEvent.click(screen.getByTestId('add-metric'));
    const removeButton = screen.getByTestId(/remove-/);
    fireEvent.click(removeButton);
    expect(screen.getByTestId('empty-canvas')).toBeInTheDocument();
  });

  it('reorders components via drag and drop', () => {
    render(<CustomReportBuilder />);
    fireEvent.click(screen.getByTestId('add-heading'));
    fireEvent.click(screen.getByTestId('add-text'));
    const items = screen.getAllByTestId(/builder-item-/);
    fireEvent.dragStart(items[0]);
    fireEvent.dragOver(items[1]);
    fireEvent.drop(items[1]);
    const reordered = screen.getAllByTestId(/builder-item-/);
    expect(reordered[0]).toHaveTextContent('Enter report text here.');
  });

  it('exports the built report', () => {
    const onExport = jest.fn();
    render(<CustomReportBuilder onExport={onExport} />);
    fireEvent.click(screen.getByTestId('add-heading'));
    fireEvent.click(screen.getByTestId('export-report'));
    expect(onExport).toHaveBeenCalledTimes(1);
    expect(onExport.mock.calls[0][0]).toHaveLength(1);
  });
});
