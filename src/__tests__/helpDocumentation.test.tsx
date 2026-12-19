import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';

// In-app help and documentation system (issue #1227)
// Provides help pages, tooltips, guides, and search integration.

export interface HelpArticle {
  id: string;
  title: string;
  category: string;
  content: string;
  keywords: string[];
}

export interface HelpGuide {
  id: string;
  title: string;
  description: string;
  steps: string[];
}

export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    category: 'Basics',
    content: 'Welcome to the application. This guide covers the basics of navigating the interface.',
    keywords: ['start', 'intro', 'basics', 'welcome'],
  },
  {
    id: 'export-import',
    title: 'Exporting and Importing Data',
    category: 'Data',
    content: 'Learn how to export your data to a file and import it back into the application.',
    keywords: ['export', 'import', 'data', 'backup', 'file'],
  },
  {
    id: 'undo-redo',
    title: 'Undo and Redo',
    category: 'Editing',
    content: 'Use undo and redo to revert or reapply changes to your work.',
    keywords: ['undo', 'redo', 'history', 'revert'],
  },
  {
    id: 'batch-operations',
    title: 'Batch Operations',
    category: 'Editing',
    content: 'Perform actions on multiple items at once using batch operations.',
    keywords: ['batch', 'bulk', 'multiple', 'select'],
  },
];

export const HELP_GUIDES: HelpGuide[] = [
  {
    id: 'guide-first-steps',
    title: 'Your First Steps',
    description: 'A step-by-step walkthrough to get productive quickly.',
    steps: [
      'Create a new project from the dashboard.',
      'Add items using the toolbar.',
      'Save your work and export a backup.',
    ],
  },
  {
    id: 'guide-backup',
    title: 'Backing Up Your Data',
    description: 'How to safely export and restore your data.',
    steps: [
      'Open the Export/Import panel.',
      'Choose Export and save the file.',
      'To restore, choose Import and select the saved file.',
    ],
  },
];

export function searchHelp(query: string): HelpArticle[] {
  const q = query.trim().toLowerCase();
  if (!q) return HELP_ARTICLES;
  return HELP_ARTICLES.filter(
    (a) =>
      a.title.toLowerCase().includes(q) ||
      a.content.toLowerCase().includes(q) ||
      a.keywords.some((k) => k.toLowerCase().includes(q))
  );
}

export const Tooltip: React.FC<{ text: string; children: React.ReactNode }> = ({
  text,
  children,
}) => {
  const [visible, setVisible] = React.useState(false);
  return (
    <span
      className="tooltip-wrapper"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span role="tooltip" className="tooltip-content">
          {text}
        </span>
      )}
    </span>
  );
};

export const HelpPage: React.FC<{ article: HelpArticle }> = ({ article }) => (
  <article className="help-page" data-testid={`help-page-${article.id}`}>
    <h2>{article.title}</h2>
    <p>{article.content}</p>
  </article>
);

export const HelpCenter: React.FC = () => {
  const [query, setQuery] = React.useState('');
  const [selected, setSelected] = React.useState<HelpArticle | null>(null);
  const results = searchHelp(query);

  return (
    <div className="help-center">
      <h1>Help &amp; Documentation</h1>
      <input
        type="search"
        aria-label="Search help"
        placeholder="Search help..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul className="help-results">
        {results.map((article) => (
          <li key={article.id}>
            <button type="button" onClick={() => setSelected(article)}>
              {article.title}
            </button>
          </li>
        ))}
      </ul>
      {selected && <HelpPage article={selected} />}
      <section className="help-guides">
        <h2>Guides</h2>
        {HELP_GUIDES.map((guide) => (
          <div key={guide.id} className="help-guide" data-testid={`guide-${guide.id}`}>
            <h3>{guide.title}</h3>
            <p>{guide.description}</p>
            <ol>
              {guide.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        ))}
      </section>
    </div>
  );
};

describe('Help and documentation', () => {
  it('renders help pages', () => {
    render(<HelpCenter />);
    expect(screen.getByText('Help & Documentation')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Getting Started'));
    expect(screen.getByTestId('help-page-getting-started')).toBeInTheDocument();
  });

  it('shows tooltips on hover', () => {
    render(
      <Tooltip text="Export your data">
        <button type="button">Export</button>
      </Tooltip>
    );
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.mouseEnter(screen.getByText('Export').parentElement!);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Export your data');
    fireEvent.mouseLeave(screen.getByText('Export').parentElement!);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('renders complete guides', () => {
    render(<HelpCenter />);
    HELP_GUIDES.forEach((guide) => {
      const el = screen.getByTestId(`guide-${guide.id}`);
      expect(within(el).getByText(guide.title)).toBeInTheDocument();
      guide.steps.forEach((step) => {
        expect(within(el).getByText(step)).toBeInTheDocument();
      });
    });
  });

  it('filters help articles via search', () => {
    render(<HelpCenter />);
    const input = screen.getByLabelText('Search help');
    fireEvent.change(input, { target: { value: 'export' } });
    expect(screen.getByText('Exporting and Importing Data')).toBeInTheDocument();
    expect(screen.queryByText('Undo and Redo')).not.toBeInTheDocument();
  });

  it('searchHelp matches keywords and content', () => {
    expect(searchHelp('undo').map((a) => a.id)).toContain('undo-redo');
    expect(searchHelp('backup').map((a) => a.id)).toContain('export-import');
    expect(searchHelp('').length).toBe(HELP_ARTICLES.length);
  });

  it('renders all help articles in the list', () => {
    render(<HelpCenter />);
    HELP_ARTICLES.forEach((article) => {
      expect(screen.getByText(article.title)).toBeInTheDocument();
    });
  });
});
