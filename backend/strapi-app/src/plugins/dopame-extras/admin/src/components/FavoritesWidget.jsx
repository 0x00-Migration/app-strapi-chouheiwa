import * as React from 'react';
import { Link } from 'react-router-dom';
import { Flex, Typography, Box, Loader } from '@strapi/design-system';
import { Star } from '@strapi/icons';
import { Widget, useFetchClient } from '@strapi/strapi/admin';

import { apiPath, editViewLink } from '../utils/helpers';

export const FavoritesWidget = () => {
  const { get } = useFetchClient();
  const [items, setItems] = React.useState(null);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    get(apiPath('/favorites'))
      .then(({ data }) => {
        if (active) setItems(data.items || []);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [get]);

  if (error) return <Widget.Error>Could not load favorites.</Widget.Error>;
  if (items === null) return <Widget.Loading>Loading favorites…</Widget.Loading>;
  if (items.length === 0)
    return (
      <Widget.NoData>
        No favorites yet. Open an entry and choose “Add to favorites”.
      </Widget.NoData>
    );

  return (
    <Flex direction="column" gap={2} alignItems="stretch">
      {items.slice(0, 6).map((item) => (
        <Box key={item.id} padding={2} background="neutral100" hasRadius>
          <Flex gap={2} alignItems="center">
            <Star aria-hidden />
            <Link
              to={editViewLink(item.uid, item.documentId)}
              style={{ textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              <Typography textColor="primary600" ellipsis>
                {item.title || item.documentId}
              </Typography>
            </Link>
          </Flex>
          <Typography variant="pi" textColor="neutral600">
            {item.displayName}
          </Typography>
        </Box>
      ))}
    </Flex>
  );
};

export default FavoritesWidget;