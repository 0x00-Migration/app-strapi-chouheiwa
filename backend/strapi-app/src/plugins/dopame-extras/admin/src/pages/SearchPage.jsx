import * as React from 'react';
import { Link } from 'react-router-dom';
import { Page, Layouts, useFetchClient, useNotification } from '@strapi/strapi/admin';
import {
  Flex,
  Typography,
  Box,
  Button,
  TextInput,
  Loader,
  EmptyStateLayout,
} from '@strapi/design-system';
import { Search, Eye } from '@strapi/icons';

import { apiPath, editViewLink, query } from '../utils/helpers';

export const SearchPage = () => {
  const { get } = useFetchClient();
  const { toggleNotification } = useNotification();
  const [term, setTerm] = React.useState('');
  const [result, setResult] = React.useState(null);
  const [loading, setLoading] = React.useState(false);

  const run = async (event) => {
    event.preventDefault();
    const q = term.trim();
    if (!q) return;
    setLoading(true);
    try {
      const { data } = await get(`${apiPath('/search')}?${query({ q })}`);
      setResult(data);
    } catch {
      toggleNotification({ type: 'danger', message: 'Search failed.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Page.Main>
      <Page.Title>Search</Page.Title>
      <Layouts.Header
        title="Search"
        subtitle="Find entries across every content type you can read."
      />
      <Layouts.Content>
        <Flex direction="column" gap={4} alignItems="stretch">
          <form onSubmit={run}>
            <Flex gap={2} alignItems="flex-end">
              <Box grow={1}>
                <TextInput
                  label="Search all content"
                  name="dopame-global-search"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="Type a word or phrase…"
                />
              </Box>
              <Button type="submit" startIcon={<Search />} loading={loading}>
                Search
              </Button>
            </Flex>
          </form>

          {loading ? (
            <Flex justifyContent="center" padding={8}>
              <Loader>Searching…</Loader>
            </Flex>
          ) : result === null ? (
            <EmptyStateLayout icon={<Search />} content="Enter a term to search across all content types." />
          ) : result.groups.length === 0 ? (
            <EmptyStateLayout content={`No entries match “${result.term}”.`} />
          ) : (
            <Flex direction="column" gap={4} alignItems="stretch">
              <Typography textColor="neutral600">
                {result.total} result{result.total === 1 ? '' : 's'} for “{result.term}”
              </Typography>
              {result.groups.map((group) => (
                <Box key={group.uid} padding={4} background="neutral0" hasRadius borderColor="neutral200" borderWidth="1px">
                  <Typography variant="delta" fontWeight="bold" textColor="neutral800">
                    {group.displayName}
                  </Typography>
                  <Flex direction="column" gap={2} alignItems="stretch" paddingTop={2}>
                    {group.items.map((item) => (
                      <Flex key={item.documentId} justifyContent="space-between" alignItems="center" gap={2}>
                        <Typography textColor="neutral700" ellipsis>
                          {item.title || item.documentId}
                        </Typography>
                        <Link to={editViewLink(group.uid, item.documentId)} style={{ textDecoration: 'none' }}>
                          <Button variant="tertiary" startIcon={<Eye />}>Open</Button>
                        </Link>
                      </Flex>
                    ))}
                  </Flex>
                </Box>
              ))}
            </Flex>
          )}
        </Flex>
      </Layouts.Content>
    </Page.Main>
  );
};

export default SearchPage;