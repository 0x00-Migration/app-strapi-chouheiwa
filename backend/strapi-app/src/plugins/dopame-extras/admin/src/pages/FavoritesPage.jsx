import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  Page,
  Layouts,
  useFetchClient,
  useNotification,
} from '@strapi/strapi/admin';
import {
  Flex,
  Typography,
  Box,
  Button,
  IconButton,
  Loader,
  EmptyStateLayout,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
} from '@strapi/design-system';
import { Star, Cross, Eye } from '@strapi/icons';

import { apiPath, editViewLink } from '../utils/helpers';

export const FavoritesPage = () => {
  const { get, post } = useFetchClient();
  const { toggleNotification } = useNotification();
  const [items, setItems] = React.useState(null);
  const [error, setError] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const { data } = await get(apiPath('/favorites'));
      setItems(data.items || []);
      setError(false);
    } catch {
      setError(true);
    }
  }, [get]);

  React.useEffect(() => {
    load();
  }, [load]);

  const unstar = async (item) => {
    try {
      await post(apiPath('/favorites/toggle'), { uid: item.uid, documentId: item.documentId });
      toggleNotification({ type: 'success', message: 'Removed from favorites.' });
      await load();
    } catch {
      toggleNotification({ type: 'danger', message: 'Could not remove the favorite.' });
    }
  };

  return (
    <Page.Main>
      <Page.Title>Favorites</Page.Title>
      <Layouts.Header
        title="Favorites"
        subtitle="Quick access to the entries you starred."
      />
      <Layouts.Content>
        {error ? (
          <EmptyStateLayout content="Could not load favorites." />
        ) : items === null ? (
          <Flex justifyContent="center" padding={8}>
            <Loader>Loading favorites…</Loader>
          </Flex>
        ) : items.length === 0 ? (
          <EmptyStateLayout
            icon={<Star />}
            content="No favorites yet. Open an entry and choose “Add to favorites”."
          />
        ) : (
          <Table colCount={4} rowCount={items.length}>
            <Thead>
              <Tr>
                <Th><Typography variant="sigma">Entry</Typography></Th>
                <Th><Typography variant="sigma">Content type</Typography></Th>
                <Th><Typography variant="sigma">Open</Typography></Th>
                <Th><Typography variant="sigma">Remove</Typography></Th>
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
                    <Link to={editViewLink(item.uid, item.documentId)} style={{ textDecoration: 'none' }}>
                      <Button variant="tertiary" startIcon={<Eye />}>Open</Button>
                    </Link>
                  </Td>
                  <Td>
                    <IconButton onClick={() => unstar(item)} label="Remove from favorites" variant="ghost">
                      <Cross />
                    </IconButton>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Layouts.Content>
    </Page.Main>
  );
};

export default FavoritesPage;