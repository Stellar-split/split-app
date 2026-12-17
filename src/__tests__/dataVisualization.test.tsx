import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react';
import { Chart, Graph, DataBinding, InteractiveChart } from '../components/DataVisualization';

describe('Data Visualization Components', () => {
  const sampleData = [
    { label: 'A', value: 10 },
    { label: 'B', value: 20 },
    { label: 'C', value: 30 },
  ];

  test('Chart renders with data', () => {
    render(<Chart data={sampleData} type="bar" />);
    expect(screen.getByTestId('chart')).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
  });

  test('Chart renders correct values', () => {
    render(<Chart data={sampleData} type="bar" />);
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
  });

  test('Graph renders nodes and edges', () => {
    const nodes = [
      { id: '1', label: 'Node 1' },
      { id: '2', label: 'Node 2' },
    ];
    const edges = [{ source: '1', target: '2' }];
    render(<Graph nodes={nodes} edges={edges} />);
    expect(screen.getByTestId('graph')).toBeInTheDocument();
    expect(screen.getByText('Node 1')).toBeInTheDocument();
    expect(screen.getByText('Node 2')).toBeInTheDocument();
  });

  test('DataBinding binds data to chart', () => {
    render(<DataBinding data={sampleData} render={(data) => <Chart data={data} type="bar" />} />);
    expect(screen.getByTestId('chart')).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  test('InteractiveChart handles hover', () => {
    render(<InteractiveChart data={sampleData} type="bar" />);
    const bar = screen.getByTestId('bar-A');
    fireEvent.mouseEnter(bar);
    expect(screen.getByTestId('tooltip')).toBeInTheDocument();
    expect(screen.getByText('A: 10')).toBeInTheDocument();
  });

  test('InteractiveChart handles click selection', () => {
    const onSelect = jest.fn();
    render(<InteractiveChart data={sampleData} type="bar" onSelect={onSelect} />);
    const bar = screen.getByTestId('bar-B');
    fireEvent.click(bar);
    expect(onSelect).toHaveBeenCalledWith({ label: 'B', value: 20 });
  });

  test('InteractiveChart clears tooltip on mouse leave', () => {
    render(<InteractiveChart data={sampleData} type="bar" />);
    const bar = screen.getByTestId('bar-C');
    fireEvent.mouseEnter(bar);
    expect(screen.getByTestId('tooltip')).toBeInTheDocument();
    fireEvent.mouseLeave(bar);
    expect(screen.queryByTestId('tooltip')).not.toBeInTheDocument();
  });
});
