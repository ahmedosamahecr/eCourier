'use client';

import { Pagination, SearchBox } from './kit';

/** Client islands for server-rendered lists: paging and the URL-bound search box. */
export function PagerClient(props: { page: number; pages: number; total: number; pageSize: number }) {
  return <Pagination {...props} />;
}

export function SearchClient({ placeholder, className }: { placeholder: string; className?: string }) {
  return <SearchBox placeholder={placeholder} className={className} />;
}
