import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Send, UserPlus, LogOut, Trash2, Lock } from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import type { ChatMessage, PrivateRoomSummary, RoomMemberInfo } from '@unlimited/shared';
import { EmptyState } from '../components/EmptyState';

export const RoomsPage: React.FC = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [searchParams] = useSearchParams();
  const [rooms, setRooms] = useState<PrivateRoomSummary[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(searchParams.get('room'));
  const [roomDetails, setRoomDetails] = useState<{
    room: PrivateRoomSummary;
    members: RoomMemberInfo[];
    messages: ChatMessage[];
  } | null>(null);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomDesc, setNewRoomDesc] = useState('');
  const [inviteUsername, setInviteUsername] = useState('');
  const [msgText, setMsgText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadRooms = async () => {
    const res = await apiFetch<{ rooms: PrivateRoomSummary[] }>('/rooms');
    setRooms(res.rooms);
    if (!activeRoomId && res.rooms.length > 0) {
      setActiveRoomId(res.rooms[0].id);
    }
  };

  const loadRoomDetails = async (id: string) => {
    const res = await apiFetch<{
      room: PrivateRoomSummary;
      members: RoomMemberInfo[];
      messages: ChatMessage[];
    }>(`/rooms/${id}`);
    setRoomDetails(res);
    socket?.emit('room:join', id);
  };

  useEffect(() => {
    loadRooms();
  }, []);

  useEffect(() => {
    if (activeRoomId) loadRoomDetails(activeRoomId);
  }, [activeRoomId]);

  useEffect(() => {
    if (!socket) return;
    const onRoomMsg = (msg: ChatMessage) => {
      if (msg.roomId === activeRoomId) {
        setRoomDetails((prev) =>
          prev
            ? { ...prev, messages: [...prev.messages.filter((m) => m.id !== msg.id), msg] }
            : prev
        );
      }
    };
    socket.on('room:message', onRoomMsg);
    return () => {
      socket.off('room:message', onRoomMsg);
    };
  }, [socket, activeRoomId]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ room: PrivateRoomSummary }>('/rooms', {
        method: 'POST',
        body: JSON.stringify({ name: newRoomName, description: newRoomDesc }),
      });
      setNewRoomName('');
      setNewRoomDesc('');
      await loadRooms();
      setActiveRoomId(res.room.id);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSendMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoomId || !msgText.trim()) return;
    const content = msgText.trim();
    setMsgText('');
    await apiFetch(`/rooms/${activeRoomId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, messageType: 'text' }),
    });
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoomId || !inviteUsername.trim()) return;
    setError(null);
    try {
      await apiFetch(`/rooms/${activeRoomId}/members`, {
        method: 'POST',
        body: JSON.stringify({ username: inviteUsername.trim() }),
      });
      setInviteUsername('');
      loadRoomDetails(activeRoomId);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleLeaveOrDelete = async () => {
    if (!roomDetails) return;
    if (roomDetails.room.myRole === 'owner') {
      await apiFetch(`/rooms/${roomDetails.room.id}`, { method: 'DELETE' });
    } else {
      await apiFetch(`/rooms/${roomDetails.room.id}/members/${user?.id}`, { method: 'DELETE' });
    }
    setActiveRoomId(null);
    setRoomDetails(null);
    loadRooms();
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(250px, 300px) 1fr', gap: 16, minHeight: '72vh' }}>
      <aside className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 14 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Private Rooms</h2>

        <form onSubmit={handleCreateRoom} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input
            className="input"
            placeholder="New room name"
            required
            value={newRoomName}
            onChange={(e) => setNewRoomName(e.target.value)}
          />
          <input
            className="input"
            placeholder="Description (optional)"
            value={newRoomDesc}
            onChange={(e) => setNewRoomDesc(e.target.value)}
          />
          <button className="btn btn-primary" type="submit">
            <Plus size={15} /> Create Private Room
          </button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {rooms.map((r) => (
            <button
              key={r.id}
              onClick={() => setActiveRoomId(r.id)}
              className={`nav-item ${r.id === activeRoomId ? 'active' : ''}`}
              style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Lock size={13} color="var(--brand-cyan)" />
                <strong>{r.name}</strong>
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {r.memberCount} member(s) • {r.myRole}
              </span>
            </button>
          ))}
        </div>
      </aside>

      <section className="panel" style={{ display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
        {!roomDetails ? (
          <div style={{ padding: 24 }}>
            <EmptyState
              title="No private room selected"
              description="Create an invite-only private room or join one via a QR invitation."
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
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div>
                <strong>{roomDetails.room.name}</strong>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {roomDetails.members.length} members • Private by default
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {(roomDetails.room.myRole === 'owner' || roomDetails.room.myRole === 'admin') && (
                  <form onSubmit={handleInvite} style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input"
                      style={{ width: 150, padding: '6px 10px', fontSize: 13 }}
                      placeholder="Add @username"
                      value={inviteUsername}
                      onChange={(e) => setInviteUsername(e.target.value)}
                    />
                    <button className="btn btn-secondary" type="submit" style={{ padding: '6px 10px' }}>
                      <UserPlus size={14} />
                    </button>
                  </form>
                )}
                <button className="btn btn-danger" style={{ padding: '6px 10px' }} onClick={handleLeaveOrDelete}>
                  {roomDetails.room.myRole === 'owner' ? <Trash2 size={14} /> : <LogOut size={14} />}
                  <span>{roomDetails.room.myRole === 'owner' ? 'Delete' : 'Leave'}</span>
                </button>
              </div>
            </div>

            {error && <div style={{ padding: '8px 18px', color: 'var(--status-danger)', fontSize: 13 }}>{error}</div>}

            <div style={{ flex: 1, padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {roomDetails.messages.map((m) => (
                <div
                  key={m.id}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-elevated)',
                    alignSelf: m.senderId === user?.id ? 'flex-end' : 'flex-start',
                    maxWidth: '80%',
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--brand-cyan)', marginBottom: 2 }}>
                    {m.sender?.displayName} (@{m.sender?.username})
                  </div>
                  <div style={{ fontSize: 14 }}>{m.content}</div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSendMsg}
              style={{ padding: 12, borderTop: '1px solid var(--border-subtle)', display: 'flex', gap: 8 }}
            >
              <input
                className="input"
                placeholder={`Message #${roomDetails.room.name}...`}
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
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
