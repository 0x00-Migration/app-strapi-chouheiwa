import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  Page,
  Layouts,
  ConfirmDialog,
  useFetchClient,
  useNotification,
} from '@strapi/strapi/admin';
import {
  Flex,
  Typography,
  Button,
  Loader,
  EmptyStateLayout,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Dialog,
} from '@strapi/design-system';
import { Trash, Check, Eye } from '@strapi/icons';

import { apiPath, editViewLink } from '../utils/helpers';

export const TrashPage = () => {
  const { get, post, del } = useFetchClient();
  const { toggleNotification } = useNotification();
  const [items, setItems] = React.useState(null);
  const [error, setError] = React.useState(false);
  const [purgeTarget, setPurgeTarget] = React.useState(null);
  const [busyId, setBusyId] = React.useState(null);

  const load = React.useCallback(async () => {
    try {
      const { data } = await get(apiPath('/trash'));
      setItems(data.items || []);
      setError(false);
    } catch {
      setError(true);
    }
  }, [get]);

  React.useEffect(() => {
    load();
  }, [load]);

  const restore = async (item) => {
    setBusyId(item.id);
    try {
      const { data } = await post(apiPath(`/trash/${item.id}/restore`));
      toggleNotification({ type: 'success', message: 'Restored as a draft.' });
      await load();
      return data;
    } catch {
      toggleNotification({ type: 'danger', message: 'Could not restore the entry.' });
      return null;
    } finally {
      setBusyId(null);
    }
  };

  const purge = async () => {
    if (!purgeTarget) return;
    try {
      await del(apiPath(`/trash/${purgeTarget.id}`));
      toggleNotification({ type: 'success', message: 'Permanently deleted.' });
      setPurgeTarget(null);
      await load();
    } catch {
      toggleNotification({ type: 'danger', message: 'Could not delete the entry.' });
    }
  };

  return (
    <Page.Main>
      <Page.Title>Trash</Page.Title>
      <Layouts.Header
        title="Trash"
        subtitle="Deleted entries are kept here. Restore brings an entry back as a draft; delete removes it permanently."
      />
      <Layouts.Content>
        {error ? (
          <EmptyStateLayout content="Could not load the trash." />
        ) : items === null ? (
          <Flex justifyContent="center" padding={8}>
            <Loader>Loading trash…</Loader>
          </Flex>
        ) : items.length === 0 ? (
          <EmptyStateLayout icon={<Trash />} content="The trash is empty." />
        ) : (
          <Table colCount={5} rowCount={items.length}>
            <Thead>
              <Tr>
                <Th><Typography variant="sigma">Entry</Typography></Th>
                <Th><Typography variant="sigma">Content type</Typography></Th>
                <Th><Typography variant="sigma">Deleted</Typography></Th>
                <Th><Typography variant="sigma">Restore</Typography></Th>
                <Th><Typography variant="sigma">Delete permanently</Typography></Th>
              </Tr>
            </Thead>
            <Tbody>
              {items.map((item) => (
                <Tr key={item.id}>
                  <Td>
                    <Typography textColor="neutral800" fontWeight="bold">
                      {item.title || item.documentId}
                    </Typography>
                  </Td>
                  <Td><Typography textColor="neutral600">{item.displayName}</Typography></Td>
                  <Td>
                    <Typography textColor="neutral600">
                      {item.deletedAt ? new Date(item.deletedAt).toLocaleString() : '—'}
                      {item.deletedByName ? ` · ${item.deletedByName}` : ''}
                    </Typography>
                  </Td>
                  <Td>
                    <Button
                      variant="secondary"
                      startIcon={<Check />}
                      onClick={() => restore(item)}
                      loading={busyId === item.id}
                      disabled={!item.canRestore}
                    >
                      Restore
                    </Button>
                  </Td>
                  <Td>
                    <Button
                      variant="danger-light"
                      startIcon={<Trash />}
                      onClick={() => setPurgeTarget(item)}
                      disabled={!item.canPurge}
                    >
                      Delete
                    </Button>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Layouts.Content>
      <Dialog.Root open={Boolean(purgeTarget)} onOpenChange={(o) => !o && setPurgeTarget(null)}>
        <ConfirmDialog
          title="Delete permanently"
          onConfirm={purge}
          onCancel={() => setPurgeTarget(null)}
        >
          {`Permanently delete “${purgeTarget?.title || purgeTarget?.documentId || ''}”? This cannot be undone.`}
        </ConfirmDialog>
      </Dialog.Root>
    </Page.Main>
  );
};

export default TrashPage;