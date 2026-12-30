import React from 'react';
import { Book, Chapter } from '../../types';
import { Search, X } from 'lucide-react';
import { highlightText } from './utils';
import { SearchSortMode } from './types';

interface BookSearchViewProps {
  activeBook: Book;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  searchSortMode: SearchSortMode;
  setSearchSortMode: (mode: SearchSortMode) => void;
  onClose: () => void;
  onSelectChapter: (chapterId: string) => void;
}

export function BookSearchView({
  activeBook,
  searchQuery,
  setSearchQuery,
  searchSortMode,
  setSearchSortMode,
  onClose,
  onSelectChapter
}: BookSearchViewProps) {
  const getSnippets = (content: string, query: string) => {
    if (!query) return [];
    const paragraphs = content.split('\n');
    const snippets: string[] = [];
    paragraphs.forEach(p => {
      if (p.toLowerCase().includes(query.toLowerCase())) {
        const index = p.toLowerCase().indexOf(query.toLowerCase());
        const start = Math.max(0, index - 20);
        const end = Math.min(p.length, index + query.length + 40);
        let snippet = p.substring(start, end);
        if (start > 0) snippet = '...' + snippet;
        if (end < p.length) snippet = snippet + '...';
        snippets.push(snippet);
      }
    });
    return snippets;
  };

  const searchResults: { chapter: Chapter; snippets: string[]; matchCount: number }[] = [];
  if (searchQuery) {
    activeBook.chapters.forEach(chapter => {
      const snippets = getSnippets(chapter.content, searchQuery);
      const titleMatch = chapter.title.toLowerCase().includes(searchQuery.toLowerCase());

      if (snippets.length > 0 || titleMatch) {
        const matchCount =
          (chapter.content.toLowerCase().match(new RegExp(searchQuery.toLowerCase(), 'g')) || [])
            .length + (titleMatch ? 1 : 0);
        searchResults.push({
          chapter,
          snippets: titleMatch && snippets.length === 0 ? [chapter.title] : snippets,
          matchCount
        });
      }
    });

    if (searchSortMode === 'most_mentioned') {
      searchResults.sort((a, b) => b.matchCount - a.matchCount);
    } else if (searchSortMode === 'comprehensive') {
      searchResults.sort((a, b) => {
        const aTitleMatch = a.chapter.title.toLowerCase().includes(searchQuery.toLowerCase());
        const bTitleMatch = b.chapter.title.toLowerCase().includes(searchQuery.toLowerCase());
        if (aTitleMatch && !bTitleMatch) return -1;
        if (!aTitleMatch && bTitleMatch) return 1;
        return b.matchCount - a.matchCount;
      });
    }
  }

  return (
    <div className="absolute inset-0 z-50 bg-paper flex flex-col search-page">
      <h1 className="font-serif font-bold text-xl truncate px-4 pt-5">全书搜索 · {activeBook.title}</h1>
      {/* Search Header */}
      <div className="p-4 flex items-center gap-3">
        <div className="search-field">
          <Search size={18} className="text-gray-400" />
          <input
            autoFocus
            type="text"
            placeholder="搜索关键词..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="flex-1 bg-transparent border-none outline-none ml-2 text-sm text-gray-800"
          />
          {searchQuery && (
            <button
              aria-label="清空搜索" onClick={() => setSearchQuery('')}
              className="text-gray-400 p-1 hover:text-gray-600"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <button
          onClick={() => {
            onClose();
            setSearchQuery('');
          }}
          className="text-gray-600 text-sm whitespace-nowrap"
        >
          取消
        </button>
      </div>

      {/* Sort Tabs */}
      <div className="book-tabs mx-4">
        <button
          onClick={() => setSearchSortMode('comprehensive')}
          aria-pressed={searchSortMode === 'comprehensive'}
        >
          综合
        </button>
        <button
          onClick={() => setSearchSortMode('most_mentioned')}
          aria-pressed={searchSortMode === 'most_mentioned'}
        >
          提到最多
        </button>
        <button
          onClick={() => setSearchSortMode('chapter_order')}
          aria-pressed={searchSortMode === 'chapter_order'}
        >
          按章节顺序
        </button>
      </div>

      {/* Search Results */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {!searchQuery ? (
          <div className="text-center text-gray-400 mt-10 text-sm">输入关键词进行搜索</div>
        ) : searchResults.length === 0 ? (
          <div className="text-center text-gray-400 mt-10 text-sm">未找到相关内容</div>
        ) : (
          searchResults.map(result => (
            <div key={result.chapter.id} className="space-y-2">
              <div className="text-sm font-semibold text-gray-700 mb-2 break-words">{result.chapter.title}</div>
              {result.snippets.map((snippet, i) => (
                <button
                  key={i}
                  onClick={() => onSelectChapter(result.chapter.id)}
                  className="block w-full text-left bg-surface border p-4 rounded-xl text-[15px] text-gray-700 leading-7 break-words hover:border-brand-300"
                >
                  {highlightText(snippet, searchQuery)}
                </button>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
