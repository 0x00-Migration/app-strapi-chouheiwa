import * as React from 'react';
import { useParams } from 'react-router-dom';
import { Button, Modal, Flex, Typography, Textarea, Box, IconButton, Loader } from '@strapi/design-system';
import { Pencil, Plus, Trash } from '@strapi/icons';
import { useFetchClient, useNotification } from '@strapi/strapi/admin';

import { apiPath, query } from '../utils/helpers';

const NotesButton = ({ slug }) => {
  const { id: documentId } = useParams();
  const uid = slug;
  const { get, post, del } = useFetchClient();
  const { toggleNotification } = useNotification();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(false);
  const [body, setBody] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    if (!uid || !documentId) return;
    setLoading(true);
    try {
      const { data } = await get(`${apiPath('/notes')}?${query({ uid, documentId })}`);
      setItems(data.items || []);
    } catch {
      toggleNotification({ type: 'danger', message: 'Could not load notes.' });
    } finally {
      setLoading(false);
    }
  }, [uid, documentId, get, toggleNotification]);

  React.useEffect(() => {
    if (open) load();
  }, [open, load]);

  if (!uid || !documentId) return null;

  const add = async () => {
    const text = body.trim();
    if (!text) return;
    setSaving(true);
    try {
      await post(apiPath('/notes'), { uid, documentId, body: text });
      setBody('');
      await load();
      toggleNotification({ type: 'success', message: 'Note added.' });
    } catch {
      toggleNotification({ type: 'danger', message: 'Could not add the note.' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    try {
      await del(apiPath(`/notes/${id}`));
      await load();
    } catch {
      toggleNotification({ type: 'danger', message: 'Could not delete the note.' });
    }
  };

  return (
    <>
      <Button variant="tertiary" startIcon={<Pencil />} onClick={() => setOpen(true)} fullWidth>
        Notes
      </Button>
      <Modal.Root open={open} onOpenChange={setOpen}>
        <Modal.Content>
          <Modal.Header>
            <Modal.Title>Entry notes</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Flex direction="column" gap={4} alignItems="stretch">
              {loading ? (
                <Flex justifyContent="center" padding={4}>
                  <Loader>Loading notes…</Loader>
                </Flex>
              ) : items.length === 0 ? (
                <Typography textColor="neutral600">No notes yet. Add the first one below.</Typography>
              ) : (
                items.map((note) => (
                  <Box key={note.id} padding={3} background="neutral100" hasRadius borderColor="neutral200" borderWidth="1px">
                    <Flex justifyContent="space-between" gap={2}>
                      <Typography fontWeight="bold" textColor="neutral800">
                        {note.authorName || 'Admin'}
                      </Typography>
                      {(note.mine) && (
                        <IconButton onClick={() => remove(note.id)} label="Delete note" variant="ghost">
                          <Trash />
                        </IconButton>
                      )}
                    </Flex>
                    <Typography textColor="neutral700" style={{ whiteSpace: 'pre-wrap' }}>
                      {note.body}
                    </Typography>
                  </Box>
                ))
              )}
              <Textarea
                label="Add a note"
                name="dopame-note-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write an editorial note for this entry…"
                rows={3}
              />
              <Flex justifyContent="flex-end">
                <Button startIcon={<Plus />} onClick={add} loading={saving} disabled={!body.trim()}>
                  Add note
                </Button>
              </Flex>
            </Flex>
          </Modal.Body>
        </Modal.Content>
      </Modal.Root>
    </>
  );
};

export default NotesButton;