import { useEffect } from 'react';

/** Sets the tab title to "Triptych · <page>", or plain "Triptych". */
export function usePageTitle(page?: string) {
  useEffect(() => {
    document.title = page ? `Triptych · ${page}` : 'Triptych';
  }, [page]);
}
