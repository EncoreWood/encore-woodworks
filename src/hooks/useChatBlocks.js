import { useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

/**
 * The people the signed-in user has blocked in chat, and the two actions on them.
 * A block is personal: it is stored against the blocker's email and only ever
 * hides the blocked person's messages in that person's own chat, so nobody else's
 * view changes and no message is deleted.
 */
export default function useChatBlocks(userEmail) {
  const queryClient = useQueryClient();

  const { data: blocks = [] } = useQuery({
    queryKey: ['chatBlocks', userEmail],
    queryFn: () => base44.entities.ChatBlock.filter({ blocker_email: userEmail }),
    enabled: !!userEmail,
  });

  const blockMutation = useMutation({
    mutationFn: ({ name, email }) => base44.entities.ChatBlock.create({
      blocker_email: userEmail,
      blocked_name: name,
      blocked_email: email || null,
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['chatBlocks', userEmail] }),
  });

  const unblockMutation = useMutation({
    mutationFn: (id) => base44.entities.ChatBlock.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['chatBlocks', userEmail] }),
  });

  // A message is hidden when it comes from someone on the list. The email is the
  // dependable handle; older messages only carry a name, so fall back to that.
  const isBlocked = useCallback((msg) => blocks.some((b) =>
    (b.blocked_email && msg.user_email && b.blocked_email === msg.user_email) ||
    b.blocked_name === msg.user_name
  ), [blocks]);

  return { blocks, block: blockMutation, unblock: unblockMutation, isBlocked };
}