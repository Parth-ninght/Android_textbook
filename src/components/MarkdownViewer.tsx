import React from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';

interface MarkdownViewerProps {
  content: string;
  onContentChange?: (newContent: string) => void;
  className?: string;
}

export const MarkdownViewer: React.FC<MarkdownViewerProps> = ({ content, onContentChange, className }) => {
  const lines = content.split('\n');
  const customUrlTransform = (url: string) => {
    if (url.startsWith('data:')) {
      return url;
    }
    return defaultUrlTransform(url);
  };

  return (
    <div className={`prose prose-indigo max-w-none ${className || ''} markdown-body`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        urlTransform={customUrlTransform}
        components={{
          img: ({node, ...props}) => (
            <img {...props} className="max-w-full h-auto rounded-lg shadow-sm my-4" />
          ),
          audio: ({node, ...props}) => (
            <audio controls {...props} className="w-full my-4" />
          ),
          li: ({ node, children, ...props }) => {
            const line = node.position?.start.line;
            if (!onContentChange || !line || !props.className?.includes('task-list-item')) {
              return <li {...props}>{children}</li>;
            }
            const original = lines[line - 1];
            const match = original?.match(/^(\s*(?:>\s*)*(?:[-+*]|\d+[.)])\s+)\[([ xX])\]/);
            if (!match) return <li {...props}>{children}</li>;
            const checked = match[2] !== ' ';
            const toggle = () => {
              const next = lines.slice();
              const start = match[1].length;
              next[line - 1] = original.slice(0, start) + (checked ? '[ ]' : '[x]') + original.slice(start + 3);
              onContentChange(next.join('\n'));
            };
            return (
              <li className="flex items-start gap-3 my-2 list-none ml-0 pl-0">
                <input type="checkbox" checked={checked} onChange={toggle} aria-label="切换待办状态"
                  className="mt-1 w-5 h-5 accent-amber-500 cursor-pointer" />
                <div className={'flex-1 [&_input:disabled]:hidden ' + (checked ? 'line-through opacity-80' : '')}>
                  {children}
                </div>
              </li>
            );
          },
          ul: ({ node, className, children, ...props }) => {
            const hasChecklist = className?.includes('contains-task-list');
            return <ul className={`${hasChecklist ? 'pl-0' : ''} ${className || ''}`} {...props}>{children}</ul>;
          }
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
