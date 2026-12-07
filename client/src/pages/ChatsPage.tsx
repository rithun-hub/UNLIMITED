import React, { useEffect, useRef, useState } from 'react';
import { Send, Search, Paperclip, Trash2 } from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { getOptimalChunkSize, transferEngine } from '../services/transferEngine';
import { formatRelativeTime } from '../utils/format';
import type { ChatMessage, ConversationSummary, PublicUser } from '@unlimited/shared';
import { EmptyState } from '../components/EmptyState';

export const ChatsPage: React.FC = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [searchResults, setSearchResults] = useState<PublicUser[]>([]);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeConversation = conversations.find((c) => c.id === activeId) || null;

  const loadConversations = async () => {
    const res = await apiFetch<{ conversations: ConversationSummary[] }>('/chats');
    setConversations(res.conversations);
    if (!activeId && res.conversations.length > 0) {
      setActiveId(res.conversations[0].id);
    }
  };

  const loadMessages = async (convId: string) => {
    const res = await apiFetch<{ messages: ChatMessage[] }>(`/chats/${convId}/messages`);
    setMessages(res.messages);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (activeId) loadMessages(activeId);
  }, [activeId]);

  useEffect(() => {
    if (!socket) return;
    const onMessage = (msg: ChatMessage) => {
      if (msg.conversationId === activeId) {
        setMessages((prev) => [...prev.filter((m) => m.id !== msg.id), msg]);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      }
      loadConversations();
    };
    const onTyping = (data: { userId: string; isTyping: boolean }) => {
      if (activeConversation?.otherUser.id === data.userId) {
        setTypingUser(data.isTyping ? activeConversation.otherUser.displayName : null);
      }
    };
    socket.on('chat:message', onMessage);
    socket.on('chat:message-deleted', onMessage);
    socket.on('chat:typing', onTyping);
    return () => {
      socket.off('chat:message', onMessage);
      socket.off('chat:message-deleted', onMessage);
      socket.off('chat:typing', onTyping);
    };
  }, [socket, activeId, activeConversation?.otherUser.id]);

  const handleSearchUsers = async (q: string) => {
    setUserSearch(q);
    if (q.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const res = await apiFetch<{ users: PublicUser[] }>(`/users/search?q=${encodeURIComponent(q)}`);
    setSearchResults(res.users);
  };

  const startChatWith = async (targetUserId: string) => {
    const res = await apiFetch<{ conversationId: string }>('/chats', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
    setUserSearch('');
    setSearchResults([]);
    await loadConversations();
    setActiveId(res.conversationId);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !text.trim()) return;
    const content = text.trim();
    setText('');
    await apiFetch(`/chats/${activeId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, messageType: 'text' }),
    });
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeId || !activeConversation) return;
    const chunkSize = getOptimalChunkSize(file.size);
    const transferRes = await apiFetch<{ transfer: { id: string } }>('/transfers', {
      method: 'POST',
      body: JSON.stringify({
        receiverId: activeConversation.otherUser.id,
        conversationId: activeId,
        scope: 'chat',
        files: [
          {
            originalName: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            chunkSize,
            totalChunks: Math.max(1, Math.ceil(file.size / chunkSize)),
          },
        ],
      }),
    });

    await apiFetch(`/chats/${activeId}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        content: `Shared file: ${file.name}`,
        messageType: 'file',
        attachments: [
          {
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            transferId: transferRes.transfer.id,
          },
        ],
      }),
    });

    transferEngine.sendFiles(transferRes.transfer.id, activeConversation.otherUser.id, [file]);
  };

  const handleDeleteMessage = async (messageId: string) => {
    await apiFetch(`/chats/messages/${messageId}`, { method: 'DELETE' });
    if (activeId) loadMessages(activeId);
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(250px, 300px) 1fr', gap: 16, minHeight: '72vh' }}>
      {/* Conversations List */}
      <aside className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 14 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Chats</h2>
        <div style={{ position: 'relative' }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            className="input"
            style={{ paddingLeft: 30, fontSize: 13 }}
            placeholder="Find user to chat..."
            value={userSearch}
            onChange={(e) => handleSearchUsers(e.target.value)}
          />
        </div>

        {searchResults.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {searchResults.map((u) => (
              <button
                key={u.id}
                className="btn btn-secondary"
                style={{ justifyContent: 'flex-start', fontSize: 13 }}
                onClick={() => startChatWith(u.id)}
              >
                + {u.displayName} (@{u.username})
              </button>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto' }}>
          {conversations.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              No conversations yet. Search a username above to start chatting.
            </p>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveId(c.id)}
                className={`nav-item ${c.id === activeId ? 'active' : ''}`}
                style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
              >
                <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between' }}>
                  <strong>{c.otherUser.displayName}</strong>
                  {c.unreadCount > 0 && <span className="nav-badge">{c.unreadCount}</span>}
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  @{c.otherUser.username} • {c.otherUser.isOnline ? 'Online' : 'Offline'}
                </span>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Active Chat */}
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
        {!activeConversation ? (
          <div style={{ padding: 24 }}>
            <EmptyState
              title="Select a conversation"
              description="Choose an existing conversation or search for a user to start private messaging."
            />
          </div>
        ) : (
          <>
            <div
              style={{
                padding: '14px 18px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <strong>{activeConversation.otherUser.displayName}</strong>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {typingUser
                    ? `${typingUser} is typing...`
                    : activeConversation.otherUser.isOnline
                    ? 'Online'
                    : `Last seen ${formatRelativeTime(activeConversation.otherUser.lastSeenAt)}`}
                </div>
              </div>
            </div>

            <div style={{ flex: 1, padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {messages.map((m) => {
                const mine = m.senderId === user?.id;
                return (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: mine ? 'flex-end' : 'flex-start',
                      maxWidth: '75%',
                      padding: '10px 14px',
                      borderRadius: 'var(--radius-md)',
                      background: mine ? 'var(--brand-blue)' : 'var(--bg-elevated)',
                      color: mine ? '#FFFFFF' : 'var(--text-primary)',
                    }}
                  >
                    <div style={{ fontSize: 14, wordBreak: 'break-word' }}>{m.content}</div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        gap: 8,
                        marginTop: 4,
                        fontSize: 11,
                        opacity: 0.75,
                      }}
                    >
                      <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      {mine && !m.deletedAt && (
                        <button
                          onClick={() => handleDeleteMessage(m.id)}
                          aria-label="Delete message"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={handleSend}
              style={{
                padding: 12,
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                gap: 8,
                alignItems: 'center',
              }}
            >
              <label className="btn btn-ghost" style={{ padding: 8, cursor: 'pointer' }} title="Send file">
                <Paperclip size={18} />
                <input type="file" hidden onChange={handleAttachFile} />
              </label>
              <input
                className="input"
                placeholder="Write a message..."
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  socket?.emit('chat:typing', {
                    targetUserId: activeConversation.otherUser.id,
                    isTyping: e.target.value.length > 0,
                  });
                }}
              />
              <button className="btn btn-primary" type="submit">
                <Send size={16} />
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
};
