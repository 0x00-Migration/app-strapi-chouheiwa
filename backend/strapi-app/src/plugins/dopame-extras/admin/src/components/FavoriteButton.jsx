import * as React from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '@strapi/design-system';
import { Star } from '@strapi/icons';
import { useFetchClient, useNotification } from '@strapi/strapi/admin';

import { apiPath, query } from '../utils/helpers';

const FavoriteButton = ({ slug }) => {
  const { id: documentId } = useParams();
  const uid = slug;
  const { get, post } = useFetchClient();
  const { toggleNotification } = useNotification();
  const [favorited, setFavorited] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    if (!uid || !documentId) return undefined;
    get(`${apiPath('/favorites/status')}?${query({ uid, documentId })}`)
      .then(({ data }) => {
        if (active) {
          setFavorited(Boolean(data.favorited));
          setReady(true);
        }
      })
      .catch(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [uid, documentId, get]);

  if (!uid || !documentId || !ready) return null;

  const toggle = async () => {
    setBusy(true);
    try {
      const { data } = await post(apiPath('/favorites/toggle'), { uid, documentId });
      setFavorited(Boolean(data.favorited));
      toggleNotification({
        type: 'success',
        message: data.favorited ? 'Added to favorites.' : 'Removed from favorites.',
      });
    } catch {
      toggleNotification({ type: 'danger', message: 'Could not update the favorite.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      variant={favorited ? 'secondary' : 'tertiary'}
      startIcon={<Star />}
      onClick={toggle}
      loading={busy}
      fullWidth
    >
      {favorited ? 'Remove from favorites' : 'Add to favorites'}
    </Button>
  );
};

export default FavoriteButton;