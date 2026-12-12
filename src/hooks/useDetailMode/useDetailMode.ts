import { useState } from 'react';

interface DetailModeOptions<Item> {
  // What the request for the item answered with, cached or fresh.
  data: Item | undefined;
  isError: boolean;
  // The request failed because the item is not there: asking again would give
  // the same answer.
  isNotFound: boolean;
}

// What the drawer has to show: the item, a failure or the wait.
export type DetailStatus = 'loading' | 'error' | 'not-found' | 'ready';

// State of a detail drawer that shows an item and lets it be edited: view or
// edit, and whether the item was just saved. It lives in the drawer, not in a
// store: the page remounts the drawer (key) on every open, so it starts over.
export function useDetailMode<Item>({
  data,
  isError,
  isNotFound,
}: DetailModeOptions<Item>) {
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [isUpdated, setIsUpdated] = useState(false);

  // Without the item there is nothing to edit, even if the form is open.
  const isEditing = mode === 'edit' && data !== undefined;
  // A failed request wins over the cached item: if it was removed elsewhere,
  // the drawer must not keep showing it. Except while editing: a refetch that
  // fails must not take the form, and what was typed in it, away. Saving tells
  // the user if the item is gone.
  const loaded = isError && !isEditing ? undefined : data;

  let status: DetailStatus = 'loading';
  if (loaded !== undefined) {
    status = 'ready';
  } else if (isError) {
    status = isNotFound ? 'not-found' : 'error';
  }

  const startEdit = () => {
    setIsUpdated(false);
    setMode('edit');
  };

  const endEdit = () => setMode('view');

  const finishUpdate = () => {
    setIsUpdated(true);
    endEdit();
  };

  return {
    status,
    isEditing,
    isUpdated,
    loaded,
    startEdit,
    endEdit,
    finishUpdate,
  };
}
