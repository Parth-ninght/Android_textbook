import { loadView } from '../loadView';
export { RichEditor } from '../RichEditor';

// Keep the editor header and navigation in place while parsing tools load.
export const MarkdownViewer = loadView(
  () => import('../MarkdownViewer').then(m => m.MarkdownViewer),
  <div role="status" aria-label="正在准备预览" className="loading-placeholder space-y-3 py-3">
    <div className="h-3 rounded bg-gray-100" />
    <div className="h-3 w-2/3 rounded bg-gray-100" />
  </div>,
);
