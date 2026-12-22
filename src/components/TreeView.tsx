import React, { useState } from 'react';

export interface TreeNode {
  id: string;
  label: string;
  icon?: React.ReactNode;
  children?: TreeNode[];
}

export interface TreeViewProps {
  nodes: TreeNode[];
  defaultExpandedIds?: string[];
  selectedId?: string;
  onSelect?: (node: TreeNode) => void;
}

export const TreeView: React.FC<TreeViewProps> = ({
  nodes,
  defaultExpandedIds = [],
  selectedId,
  onSelect,
}) => {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(defaultExpandedIds)
  );
  const [internalSelectedId, setInternalSelectedId] = useState<string | undefined>(
    selectedId
  );

  const activeSelectedId = selectedId !== undefined ? selectedId : internalSelectedId;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelect = (node: TreeNode) => {
    setInternalSelectedId(node.id);
    onSelect?.(node);
  };

  const renderNodes = (nodeList: TreeNode[], depth: number): React.ReactNode => {
    return (
      <ul
        role={depth === 0 ? 'tree' : 'group'}
        style={{ listStyle: 'none', margin: 0, paddingLeft: depth === 0 ? 0 : 16 }}
      >
        {nodeList.map((node) => {
          const hasChildren = !!node.children && node.children.length > 0;
          const isExpanded = expandedIds.has(node.id);
          const isSelected = activeSelectedId === node.id;

          return (
            <li key={node.id} role="treeitem" aria-selected={isSelected}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer',
                  backgroundColor: isSelected ? '#dbeafe' : 'transparent',
                  fontWeight: isSelected ? 600 : 400,
                  padding: '2px 4px',
                  borderRadius: 4,
                }}
                onClick={() => handleSelect(node)}
              >
                {hasChildren ? (
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-label={isExpanded ? 'Collapse' : 'Expand'}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleExpand(node.id);
                    }}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      padding: 0,
                      width: 16,
                    }}
                  >
                    {isExpanded ? '▾' : '▸'}
                  </button>
                ) : (
                  <span style={{ width: 16, display: 'inline-block' }} />
                )}
                {node.icon && <span className="tree-node-icon">{node.icon}</span>}
                <span className="tree-node-label">{node.label}</span>
              </div>
              {hasChildren && isExpanded && renderNodes(node.children!, depth + 1)}
            </li>
          );
        })}
      </ul>
    );
  };

  return <div className="tree-view">{renderNodes(nodes, 0)}</div>;
};

export default TreeView;