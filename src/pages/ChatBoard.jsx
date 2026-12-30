import { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Link, useSearchParams } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { shopTime } from '@/lib/shopTime';
import { createPortal } from 'react-dom';
import { Plus, Trash2, Send, Paperclip, X, ExternalLink, FileText, Image, Settings, Hash, Reply, CornerUpLeft, Menu, Flag, Ban, Users } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import MessageActions from '@/components/chat/MessageActions';
import ReportMessageDialog from '@/components/chat/ReportMessageDialog';
import BlockUserDialog from '@/components/chat/BlockUserDialog';
import BlockedUsersDialog from '@/components/chat/BlockedUsersDialog';
import ChatReportsDialog from '@/components/chat/ChatReportsDialog';
import ChatEmployees from '@/components/chat/ChatEmployees';
import RoomIconPicker from '@/components/chat/RoomIconPicker';
import { getRoomIcon } from '@/lib/chatRoomIcons';
import useChatBlocks from '@/hooks/useChatBlocks';

function PhotoGallery({ photos }) {
  const [lightbox, setLightbox] = useState(null);
  if (photos.length === 0) return <p className="text-sm text-slate-400 py-8 text-center col-span-3">No photos yet</p>;
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {photos.map((photo, idx) => (
          <button key={idx} onClick={() => setLightbox(idx)} className="group relative overflow-hidden rounded-xl aspect-square bg-slate-100">
            <img src={photo.url} alt={photo.name} className="w-full h-full object-cover group-hover:opacity-80 transition-opacity" />
          </button>
        ))}
      </div>
      {lightbox !== null && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setLightbox(null)}>
          <div className="relative max-w-4xl max-h-full" onClick={e => e.stopPropagation()}>
            <img src={photos[lightbox].url} alt={photos[lightbox].name} className="max-h-[85vh] max-w-full rounded-xl object-contain" />
            <button className="absolute top-2 right-2 bg-black/50 text-white rounded-full p-1.5" onClick={() => setLightbox(null)}>
              <X className="w-4 h-4" />
            </button>
            {lightbox > 0 && (
              <button className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 text-white rounded-full p-2" onClick={() => setLightbox(l => l - 1)}>‹</button>
            )}
            {lightbox < photos.length - 1 && (
              <button className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 text-white rounded-full p-2" onClick={() => setLightbox(l => l + 1)}>›</button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// Color helper: returns a css color string from a hex or default
function getRoomColor(room, projects) {
  if (!room?.project_id) return null;
  const proj = projects?.find(p => p.id === room.project_id);
  return proj?.card_color || null;
}

function getInitials(name = '') {
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

function Avatar({ name, color, size = 'md' }) {
  const sizes = { sm: 'w-7 h-7 text-xs', md: 'w-9 h-9 text-sm', lg: 'w-11 h-11 text-base' };
  const bg = color || '#6b7280';
  return (
    <div
      className={`${sizes[size]} rounded-full flex items-center justify-center font-bold text-white flex-shrink-0`}
      style={{ backgroundColor: bg }}
    >
      {getInitials(name)}
    </div>
  );
}

function PdfViewerModal({ url, name, onClose }) {
  if (!url) return null;
  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black/80 flex flex-col items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl flex flex-col" style={{ height: '90vh' }}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-red-500" />
            <span className="text-sm font-medium text-slate-800 truncate">{name}</span>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-full transition-colors">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>
        <div className="flex-1 overflow-hidden rounded-b-xl">
          <iframe src={url} title={name} className="w-full h-full border-0 rounded-b-xl" />
        </div>
      </div>
    </div>,
    document.body
  );
}

function FileEmbed({ att, onImageClick }) {
  const [pdfOpen, setPdfOpen] = useState(false);
  const url = att.url;
  const name = att.name || 'file';
  const ext = name.split('.').pop().toLowerCase();
  const isImage = att.type === 'photo' || ['jpg','jpeg','png','gif','webp'].includes(ext);
  const isPdf = ext === 'pdf';

  if (isImage) {
    return (
      <div className="mt-1">
        <img
          src={url}
          alt={name}
          className="max-h-48 max-w-xs rounded-xl object-cover cursor-pointer border border-slate-200 hover:opacity-90 transition-opacity"
          onClick={() => onImageClick && onImageClick(url)}
        />
      </div>
    );
  }

  if (isPdf) {
    return (
      <>
        <button
          onClick={() => setPdfOpen(true)}
          className="mt-1 flex items-center gap-2 px-3 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs text-slate-600 transition-colors">
          <FileText className="w-3.5 h-3.5 flex-shrink-0 text-red-500" />
          <span className="truncate flex-1">{name}</span>
          <span className="text-slate-400 text-[10px]">Click to view</span>
        </button>
        {pdfOpen && <PdfViewerModal url={url} name={name} onClose={() => setPdfOpen(false)} />}
      </>
    );
  }

  // Other files: file card, no external link
  return (
    <div className="mt-1 flex items-center gap-2 px-3 py-2 bg-slate-100 rounded-xl text-xs text-slate-600">
      <FileText className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
      <span className="truncate flex-1">{name}</span>
    </div>
  );
}

function ChatImageLightbox({ images, index, onClose }) {
  if (index === null || !images[index]) return null;
  return (
    <div className="fixed inset-0 z-[9999] bg-black/90 flex items-center justify-center p-4" onClick={onClose}>
      <div className="relative max-w-5xl max-h-full" onClick={e => e.stopPropagation()}>
        <img src={images[index].url} alt={images[index].name} className="max-h-[90vh] max-w-full rounded-xl object-contain" />
        <button className="absolute top-2 right-2 bg-black/50 text-white rounded-full p-1.5" onClick={onClose}>
          <X className="w-4 h-4" />
        </button>
        {index > 0 && (
          <button className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 text-white rounded-full px-3 py-2 text-2xl leading-none" onClick={e => { e.stopPropagation(); onClose(index - 1); }}>‹</button>
        )}
        {index < images.length - 1 && (
          <button className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 text-white rounded-full px-3 py-2 text-2xl leading-none" onClick={e => { e.stopPropagation(); onClose(index + 1); }}>›</button>
        )}
        <p className="absolute bottom-2 left-1/2 -translate-x-1/2 text-white/60 text-xs">{index + 1} / {images.length}</p>
      </div>
    </div>
  );
}

function RoomItem({ room, selectedRoomId, unreadCounts = {}, projects = [], onSelect }) {
  const color = getRoomColor(room, projects);
  const isSelected = selectedRoomId === room.id;
  const unread = (unreadCounts && unreadCounts[room.id]) || 0;
  const RoomIcon = getRoomIcon(room.icon);
  const markColor = room.icon_color || color || (room.project_id ? '#3b82f6' : '#94a3b8');
  return (
    <button
      onClick={() => onSelect(room)}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all ${
        isSelected ? 'shadow-sm' : 'hover:bg-white/60'
      }`}
      style={isSelected ? { backgroundColor: color ? color + '22' : '#fef3c7', borderLeft: `3px solid ${color || '#d97706'}` } : {}}
    >
      {RoomIcon ? (
        <RoomIcon className="w-4 h-4 flex-shrink-0" style={{ color: markColor }} />
      ) : (
        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: markColor }} />
      )}
      <span className={`flex-1 text-sm truncate ${isSelected ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
        {room.name}
      </span>
      {unread > 0 && (
        <span className="bg-red-500 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5 min-w-[18px] text-center">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </button>
  );
}

function MessageBubble({ msg, currentUser, onReply, onReport, onBlock, replySource, accentColor, onImageClick, actionsOpen, onToggleActions }) {
  const isMe = msg.user_name === (currentUser?.full_name || currentUser?.email);
  const time = shopTime(msg.created_date);

  return (
    <div
      onClick={() => onToggleActions(msg.id)}
      className={`flex gap-3 px-4 py-1.5 hover:bg-black/[0.03] rounded-lg transition-colors cursor-pointer ${isMe ? 'flex-row-reverse' : ''}`}
    >
      <Avatar name={msg.user_name} color={isMe ? accentColor : undefined} size="sm" />
      <div className={`flex flex-col max-w-[70%] ${isMe ? 'items-end' : 'items-start'}`}>
        <div className={`flex items-baseline gap-2 mb-1 ${isMe ? 'flex-row-reverse' : ''}`}>
          <span className="text-xs font-semibold text-slate-700">{msg.user_name}</span>
          <span className="text-[10px] text-slate-400">{time}</span>
        </div>

        {/* Reply quote */}
        {replySource && (
          <div className={`mb-1 px-3 py-1.5 rounded-lg border-l-4 bg-slate-100 text-xs text-slate-500 max-w-full ${isMe ? 'border-r-4 border-l-0' : ''}`}
            style={{ borderColor: accentColor || '#94a3b8' }}>
            <span className="font-semibold">{replySource.user_name}: </span>
            <span className="truncate">{replySource.message?.slice(0, 80)}</span>
          </div>
        )}

        {msg.message && (
          <div
            className={`px-3 py-2 rounded-2xl text-sm leading-relaxed ${
              isMe
                ? 'text-white rounded-tr-sm'
                : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm shadow-sm'
            }`}
            style={isMe ? { backgroundColor: accentColor || '#1d4ed8' } : {}}
          >
            {msg.message}
          </div>
        )}

        {msg.attachments?.length > 0 && (
          <div className="mt-1 w-full space-y-1">
            {msg.attachments.map((att, idx) => (
              <FileEmbed key={idx} att={att} onImageClick={onImageClick} />
            ))}
          </div>
        )}
      </div>

      {/* Reply and safety actions — shown after tapping this message, hidden on the next tap */}
      {actionsOpen && (
        <div className="self-center flex items-center" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => onReply(msg)}
            className="p-1.5 hover:bg-slate-200 rounded-full"
            title="Reply"
          >
            <Reply className="w-3.5 h-3.5 text-slate-500" />
          </button>
          {!isMe && (
            <MessageActions
              authorName={msg.user_name}
              onReport={() => onReport(msg)}
              onBlock={() => onBlock(msg)}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default function ChatBoard() {
  // Phones open straight into the room list, so picking a chat is the first step
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try { return window.matchMedia('(max-width: 639px)').matches; } catch { return false; }
  });
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomGroup, setNewRoomGroup] = useState('encore');
  const [newMessage, setNewMessage] = useState('');
  const [currentUser, setCurrentUser] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [showFilesDialog, setShowFilesDialog] = useState(false);
  const [showPhotosDialog, setShowPhotosDialog] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [iconRoom, setIconRoom] = useState(null);
  const [showMembers, setShowMembers] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  // Only one message's actions are open at a time; tapping a message toggles its own
  const [openActionsId, setOpenActionsId] = useState(null);
  const [lightboxImages, setLightboxImages] = useState([]);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [reportTarget, setReportTarget] = useState(null);
  const [blockTarget, setBlockTarget] = useState(null);
  const [showBlocked, setShowBlocked] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const [lastSeenTimestamps, setLastSeenTimestamps] = useState(() => {
    try { return JSON.parse(localStorage.getItem('chatLastSeen') || '{}'); } catch { return {}; }
  });
  const messagesEndRef = useRef(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const fetchUser = async () => {
      const user = await base44.auth.me();
      setCurrentUser(user);
    };
    fetchUser();
  }, []);

  const { blocks, block, unblock, isBlocked } = useChatBlocks(currentUser?.email);

  const { data: openReportCount = 0 } = useQuery({
    queryKey: ['chatReportsOpenCount'],
    queryFn: () => base44.entities.ChatReport.count({ status: 'open' }),
    enabled: currentUser?.role === 'admin'
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => base44.entities.Project.list()
  });

  const { data: chatRooms = [] } = useQuery({
    queryKey: ['chatRooms'],
    queryFn: () => base44.entities.ChatRoom.list('-created_date')
  });

  // A push notification opens straight into its own room.
  const [searchParams] = useSearchParams();
  const roomParam = searchParams.get('room');
  useEffect(() => {
    if (!roomParam || selectedRoom?.id === roomParam) return;
    const match = chatRooms.find((room) => room.id === roomParam);
    if (match) {
      setSelectedRoom(match);
      setSidebarOpen(false); // the room opens over the list on phones
    }
  }, [chatRooms, selectedRoom?.id, roomParam]);

  const { data: messages = [] } = useQuery({
    queryKey: ['chatMessages', selectedRoom?.id],
    queryFn: () => {
      if (!selectedRoom) return [];
      return base44.entities.ChatMessage.filter({ room_id: selectedRoom.id }, 'created_date');
    },
    enabled: !!selectedRoom,
    refetchInterval: 5000
  });

  // Fetch all rooms' latest messages for unread counts
  const { data: allMessages = [] } = useQuery({
    queryKey: ['allChatMessages'],
    queryFn: () => base44.entities.ChatMessage.list('-created_date', 200),
    refetchInterval: 10000
  });

  // Calculate unread counts
  useEffect(() => {
    const counts = {};
    chatRooms.forEach(room => {
      const roomMessages = allMessages.filter(m => m.room_id === room.id && !isBlocked(m));
      const lastSeen = lastSeenTimestamps[room.id] || '1970-01-01';
      const unread = roomMessages.filter(m => m.created_date > lastSeen && m.user_name !== (currentUser?.full_name || currentUser?.email)).length;
      if (unread > 0) counts[room.id] = unread;
    });
    setUnreadCounts(counts);
  }, [allMessages, chatRooms, lastSeenTimestamps, currentUser, isBlocked]);

  const { data: folders = [] } = useQuery({
    queryKey: ['chatFolders', selectedRoom?.id],
    queryFn: () => {
      if (!selectedRoom) return [];
      return base44.entities.ChatFolder.filter({ room_id: selectedRoom.id });
    },
    enabled: !!selectedRoom
  });

  // Mark as read when selecting a room
  useEffect(() => {
    if (selectedRoom) {
      const now = new Date().toISOString();
      setLastSeenTimestamps(prev => {
        const updated = { ...prev, [selectedRoom.id]: now };
        localStorage.setItem('chatLastSeen', JSON.stringify(updated));
        return updated;
      });
      setUnreadCounts(prev => ({ ...prev, [selectedRoom.id]: 0 }));
    }
  }, [selectedRoom?.id]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const createRoomMutation = useMutation({
    mutationFn: (data) => base44.entities.ChatRoom.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chatRooms'] });
      setShowAddDialog(false);
      setNewRoomName('');
      setNewRoomGroup('encore');
    }
  });

  const deleteRoomMutation = useMutation({
    mutationFn: (roomId) => base44.entities.ChatRoom.delete(roomId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chatRooms'] });
      setSelectedRoom(null);
    }
  });

  const updateRoomMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.ChatRoom.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['chatRooms'] })
  });

  const sendMessageMutation = useMutation({
    mutationFn: (payload) =>
      base44.entities.ChatMessage.create({
        room_id: selectedRoom.id,
        message: payload.message,
        user_name: currentUser?.full_name || currentUser?.email,
        user_email: currentUser?.email,
        attachments: payload.attachments,
        reply_to_id: payload.reply_to_id || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chatMessages', selectedRoom?.id] });
      queryClient.invalidateQueries({ queryKey: ['allChatMessages'] });
      setNewMessage('');
      setAttachments([]);
      setReplyTo(null);
    }
  });

  const handleSendMessage = async () => {
    if ((newMessage.trim() || attachments.length > 0) && selectedRoom) {
      sendMessageMutation.mutate({
        message: newMessage.trim(),
        attachments,
        reply_to_id: replyTo?.id || null
      });
      if (attachments.length > 0) {
        try {
          const foldersData = await base44.entities.ChatFolder.filter({ room_id: selectedRoom.id });
          attachments.forEach(attachment => {
            const folderType = attachment.type === 'photo' ? 'photos' : 'files';
            const folder = foldersData.find(f => f.type === folderType);
            if (folder) {
              const updatedFiles = [...(folder.files || []), {
                name: attachment.name, url: attachment.url,
                uploaded_by: currentUser?.full_name || currentUser?.email
              }];
              base44.entities.ChatFolder.update(folder.id, { files: updatedFiles });
            }
          });

          // Sync photos to linked project's files array
          const IMAGE_EXTS = ['jpg','jpeg','png','gif','webp'];
          const photoAttachments = attachments.filter(a => {
            const ext = (a.name || '').split('.').pop().toLowerCase();
            return a.type === 'photo' || IMAGE_EXTS.includes(ext);
          });
          if (photoAttachments.length > 0 && selectedRoom.project_id && selectedRoom.project_id !== 'manual') {
            const proj = projects.find(p => p.id === selectedRoom.project_id);
            if (proj) {
              const existingFiles = proj.files || [];
              const newFiles = photoAttachments.map(a => ({ name: a.name, url: a.url, tag: 'job_photo' }));
              base44.entities.Project.update(proj.id, { files: [...existingFiles, ...newFiles] });
              queryClient.invalidateQueries({ queryKey: ['projects'] });
            }
          }
        } catch (e) {}
      }
    }
  };

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    setUploading(true);
    for (const file of files) {
      const result = await base44.integrations.Core.UploadFile({ file });
      const fileUrl = result.file_url || result.url;
      const isPhoto = file.type.startsWith('image/');
      setAttachments(prev => [...prev, { name: file.name, url: fileUrl, type: isPhoto ? 'photo' : 'file' }]);
    }
    setUploading(false);
    e.target.value = '';
  };

  const encoreRooms = chatRooms.filter(r => !r.project_id);
  const projectRooms = chatRooms.filter(r => r.project_id);
  const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);

  // Live copy of the open room, so a member change shows up straight away
  const activeRoom = chatRooms.find(r => r.id === selectedRoom?.id) || selectedRoom;
  const ActiveRoomIcon = getRoomIcon(activeRoom?.icon);

  const accentColor = selectedRoom ? (getRoomColor(selectedRoom, projects) || (selectedRoom.project_id ? '#3b82f6' : '#d97706')) : '#d97706';

  // Build reply source map from messages
  const messageMap = Object.fromEntries(messages.map(m => [m.id, m]));

  // Messages from people this user blocked stay out of their own view
  const visibleMessages = messages.filter(m => !isBlocked(m));

  // Collect all images in the current room for lightbox navigation
  const chatImages = messages.flatMap(m =>
    (m.attachments || []).filter(a => {
      const ext = (a.name || '').split('.').pop().toLowerCase();
      return a.type === 'photo' || ['jpg','jpeg','png','gif','webp'].includes(ext);
    }).map(a => ({ url: a.url, name: a.name }))
  );

  const handleImageClick = (url) => {
    const idx = chatImages.findIndex(img => img.url === url);
    setLightboxImages(chatImages);
    setLightboxIndex(idx >= 0 ? idx : 0);
  };

  const handleLightboxClose = (newIndex) => {
    if (typeof newIndex === 'number') setLightboxIndex(newIndex);
    else { setLightboxIndex(null); setLightboxImages([]); }
  };

  const handleRoomSelect = (room) => {
    setSelectedRoom(room);
    setSidebarOpen(false);
  };



  return (
    <div className="h-full min-h-0 flex bg-slate-100 overflow-hidden">

      {/* Mobile backdrop — only closes when tapping the dimmed area directly, not the sidebar */}
      {sidebarOpen && (
        <div
          className="sm:hidden fixed inset-0 z-30 bg-black/40"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar — always visible on desktop, slide-in drawer on mobile */}
      <aside
        className={`
          fixed sm:static inset-y-0 left-0 z-40
          w-full sm:w-72 bg-white border-r border-slate-200 flex flex-col shadow-xl flex-shrink-0
          transition-transform duration-200 ease-in-out
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full sm:translate-x-0'}
        `}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-200 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900">Team Chat</h1>
              {totalUnread > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">
                  {totalUnread}
                </span>
              )}
            </div>
            <div className="flex gap-1">
              {currentUser?.role === 'admin' && openReportCount > 0 && (
                <button onClick={() => setShowReports(true)} className="relative p-1.5 hover:bg-slate-100 rounded-lg transition-colors" title="Reported messages">
                  <Flag className="w-4 h-4 text-red-500" />
                  <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[9px] font-bold rounded-full px-1 min-w-[14px] text-center">
                    {openReportCount}
                  </span>
                </button>
              )}
              {blocks.length > 0 && (
                <button onClick={() => setShowBlocked(true)} className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors" title="Blocked people">
                  <Ban className="w-4 h-4 text-slate-500" />
                </button>
              )}
              {currentUser?.role === 'admin' && (
                <button onClick={() => setShowSettings(true)} className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors" title="Manage Rooms">
                  <Settings className="w-4 h-4 text-slate-500" />
                </button>
              )}
              <button onClick={() => setShowAddDialog(true)} className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors" title="New Room">
                <Plus className="w-4 h-4 text-slate-500" />
              </button>
              <button
                className="sm:hidden p-1.5 hover:bg-slate-100 rounded-lg transition-colors"
                onClick={() => setSidebarOpen(false)}
                title="Close"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable room list */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-5">
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-1">Encore Chats</p>
            <div className="space-y-0.5">
              {encoreRooms.length === 0 ? (
                <p className="text-xs text-slate-400 px-3 py-2">No rooms yet</p>
              ) : encoreRooms.map(room => (
                <RoomItem key={room.id} room={room} selectedRoomId={selectedRoom?.id} unreadCounts={unreadCounts} projects={projects} onSelect={handleRoomSelect} />
              ))}
            </div>
          </div>

          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-1">Project Chats</p>
            <div className="space-y-0.5">
              {projectRooms.length === 0 ? (
                <p className="text-xs text-slate-400 px-3 py-2">No project rooms yet</p>
              ) : projectRooms.map(room => (
                <RoomItem key={room.id} room={room} selectedRoomId={selectedRoom?.id} unreadCounts={unreadCounts} projects={projects} onSelect={handleRoomSelect} />
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        {selectedRoom ? (
          <>
            {/* Header */}
            <div className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 flex items-center justify-between shadow-sm flex-shrink-0">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                {/* Rooms button — mobile only */}
                <button
                  className="sm:hidden flex items-center gap-1 px-2.5 py-1.5 bg-amber-100 hover:bg-amber-200 rounded-lg flex-shrink-0 text-amber-700 font-semibold text-xs"
                  onClick={() => setSidebarOpen(true)}
                  title="Rooms"
                >
                  <Menu className="w-4 h-4" />
                  Rooms
                </button>
                {ActiveRoomIcon ? (
                  <ActiveRoomIcon className="w-5 h-5 flex-shrink-0" style={{ color: activeRoom?.icon_color || accentColor }} />
                ) : (
                  <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: accentColor }} />
                )}
                <div className="min-w-0">
                  <h2 className="font-bold text-slate-900 text-base truncate">{selectedRoom.name}</h2>
                  {selectedRoom.description && <p className="text-xs text-slate-500 truncate">{selectedRoom.description}</p>}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => setShowMembers(true)} className="relative p-2 hover:bg-slate-100 rounded-lg transition-colors" title="Room members">
                  <Users className="w-4 h-4 text-slate-500" />
                  {(activeRoom?.employees?.length || 0) > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 bg-slate-600 text-white text-[9px] font-bold rounded-full px-1 min-w-[14px] text-center">
                      {activeRoom.employees.length}
                    </span>
                  )}
                </button>
                <button onClick={() => setShowFilesDialog(true)} className="p-2 hover:bg-slate-100 rounded-lg transition-colors" title="Files">
                  <FileText className="w-4 h-4 text-slate-500" />
                </button>
                <button onClick={() => setShowPhotosDialog(true)} className="p-2 hover:bg-slate-100 rounded-lg transition-colors" title="Photos">
                  <Image className="w-4 h-4 text-slate-500" />
                </button>
                {selectedRoom.project_id && selectedRoom.project_id !== 'manual' && (
                  <Link to={createPageUrl("ProjectDetails") + "?id=" + selectedRoom.project_id}>
                    <button className="p-2 hover:bg-slate-100 rounded-lg transition-colors" title="View Project">
                      <ExternalLink className="w-4 h-4 text-blue-500" />
                    </button>
                  </Link>
                )}
                {currentUser?.role === 'admin' && (
                  <button onClick={() => deleteRoomMutation.mutate(selectedRoom.id)} className="p-2 hover:bg-red-50 rounded-lg transition-colors" title="Delete Room">
                    <Trash2 className="w-4 h-4 text-red-400" />
                  </button>
                )}
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 min-h-0 overflow-y-auto py-4 space-y-0.5">
              {visibleMessages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-slate-400">
                  <Hash className="w-12 h-12 opacity-30" />
                  <p className="text-sm">No messages yet. Start the conversation!</p>
                </div>
              ) : (
                visibleMessages.map(msg => (
                  <MessageBubble
                    key={msg.id}
                    msg={msg}
                    currentUser={currentUser}
                    onReply={setReplyTo}
                    onReport={setReportTarget}
                    onBlock={setBlockTarget}
                    replySource={msg.reply_to_id ? messageMap[msg.reply_to_id] : null}
                    accentColor={accentColor}
                    onImageClick={handleImageClick}
                    actionsOpen={openActionsId === msg.id}
                    onToggleActions={(id) => setOpenActionsId(prev => (prev === id ? null : id))}
                  />
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="bg-white border-t border-slate-200 px-4 py-3 flex-shrink-0">
              {/* Reply preview */}
              {replyTo && (
                <div className="flex items-center gap-2 mb-2 px-3 py-2 bg-slate-100 rounded-xl border-l-4 text-xs text-slate-600"
                  style={{ borderColor: accentColor }}>
                  <CornerUpLeft className="w-3 h-3 text-slate-400 flex-shrink-0" />
                  <span className="flex-1 truncate"><span className="font-semibold">{replyTo.user_name}:</span> {replyTo.message?.slice(0, 80)}</span>
                  <button onClick={() => setReplyTo(null)}><X className="w-3 h-3 text-slate-400 hover:text-slate-600" /></button>
                </div>
              )}

              {/* Attachment previews */}
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2">
                  {attachments.map((att, idx) => (
                    <div key={idx} className="relative">
                      {att.type === 'photo'
                        ? <img src={att.url} alt={att.name} className="h-14 w-14 object-cover rounded-lg border border-slate-200" />
                        : <div className="h-14 w-14 bg-slate-100 rounded-lg border border-slate-200 flex items-center justify-center"><Paperclip className="w-5 h-5 text-slate-500" /></div>
                      }
                      <button onClick={() => setAttachments(prev => prev.filter((_, i) => i !== idx))}
                        className="absolute -top-1.5 -right-1.5 bg-red-500 rounded-full p-0.5">
                        <X className="w-2.5 h-2.5 text-white" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-end gap-2">
                <div className="flex-1 flex items-end bg-slate-100 rounded-2xl px-4 py-2 gap-2">
                  <Textarea
                    value={newMessage}
                    onChange={e => setNewMessage(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder="Message... (Enter to send, Shift+Enter for new line)"
                    className="flex-1 bg-transparent border-0 shadow-none resize-none text-sm focus-visible:ring-0 p-0 min-h-[24px] max-h-32"
                    rows={1}
                  />
                  <label className="cursor-pointer flex-shrink-0">
                    <input type="file" multiple onChange={handleFileUpload} disabled={uploading} className="hidden" />
                    <span className="p-1 hover:bg-slate-200 rounded-full block transition-colors">
                      <Paperclip className="w-4 h-4 text-slate-500" />
                    </span>
                  </label>
                </div>
                <button
                  onClick={handleSendMessage}
                  disabled={(newMessage.trim() === '' && attachments.length === 0) || sendMessageMutation.isPending}
                  className="p-3 rounded-full text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
                  style={{ backgroundColor: accentColor }}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-slate-400">
            <div className="w-20 h-20 rounded-full bg-slate-200 flex items-center justify-center">
              <Hash className="w-10 h-10 opacity-40" />
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold text-slate-500">Select a chat room</p>
              <p className="text-sm text-slate-400">Choose a room from the sidebar to start messaging</p>
            </div>
            <button
              className="sm:hidden mt-2 px-5 py-2.5 bg-amber-600 text-white text-sm font-semibold rounded-xl flex items-center gap-2"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-4 h-4" /> Browse Rooms
            </button>
          </div>
        )}
      </main>

      {/* Files Dialog */}
      <Dialog open={showFilesDialog} onOpenChange={setShowFilesDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Files — {selectedRoom?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {(() => {
              const files = folders.find(f => f.type === 'files')?.files || [];
              return files.length === 0
                ? <p className="text-sm text-slate-400 py-8 text-center">No files uploaded yet</p>
                : files.map((file, idx) => {
                    const ext = (file.name || '').split('.').pop().toLowerCase();
                    const isPdf = ext === 'pdf';
                    return (
                      <div key={idx} className="rounded-xl border border-slate-200 overflow-hidden">
                        <div className="flex items-center gap-3 px-3 py-2 bg-slate-50">
                          <FileText className="w-4 h-4 text-slate-500 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{file.name}</p>
                            <p className="text-xs text-slate-400">{file.uploaded_by}</p>
                          </div>
                          <a href={file.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline flex-shrink-0">Open</a>
                        </div>
                      </div>
                    );
                  });
            })()}
          </div>
        </DialogContent>
      </Dialog>

      {/* Photos Dialog */}
      <Dialog open={showPhotosDialog} onOpenChange={setShowPhotosDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Photos — {selectedRoom?.name}</DialogTitle></DialogHeader>
          <PhotoGallery photos={folders.find(f => f.type === 'photos')?.files || []} />
        </DialogContent>
      </Dialog>

      {/* Add Room Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Chat Room</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Room Name</Label>
              <Input value={newRoomName} onChange={e => setNewRoomName(e.target.value)} placeholder="e.g. General, Kitchen Project" className="mt-1" />
            </div>
            <div>
              <Label>Group</Label>
              <Select value={newRoomGroup} onValueChange={setNewRoomGroup}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="encore">Encore Chats</SelectItem>
                  <SelectItem value="project">Project Chats</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowAddDialog(false)}>Cancel</Button>
              <Button onClick={() => {
                if (newRoomName.trim()) {
                  createRoomMutation.mutate({ name: newRoomName.trim(), project_id: newRoomGroup === 'project' ? 'manual' : undefined });
                }
              }} disabled={!newRoomName.trim() || createRoomMutation.isPending} className="bg-amber-600 hover:bg-amber-700">
                Create
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Chat Image Lightbox */}
      {createPortal(
        <ChatImageLightbox images={lightboxImages} index={lightboxIndex} onClose={handleLightboxClose} />,
        document.body
      )}

      {/* Report a message */}
      <ReportMessageDialog
        open={!!reportTarget}
        onOpenChange={(open) => !open && setReportTarget(null)}
        message={reportTarget}
        room={selectedRoom}
        currentUser={currentUser}
      />

      {/* Block a person */}
      <BlockUserDialog
        open={!!blockTarget}
        onOpenChange={(open) => !open && setBlockTarget(null)}
        name={blockTarget?.user_name}
        onBlock={() => block.mutateAsync({ name: blockTarget.user_name, email: blockTarget.user_email })}
      />

      {/* Blocked people */}
      <BlockedUsersDialog
        open={showBlocked}
        onOpenChange={setShowBlocked}
        blocks={blocks}
        onUnblock={(id) => unblock.mutate(id)}
        unblocking={unblock.isPending}
      />

      {/* Reported messages — admins only */}
      <ChatReportsDialog open={showReports} onOpenChange={setShowReports} />

      {/* Room members — decides who gets a phone push for this room */}
      <ChatEmployees open={showMembers} onOpenChange={setShowMembers} room={activeRoom} />

      {/* Room icon — picked from the Manage Chat Rooms list */}
      <RoomIconPicker
        open={!!iconRoom}
        onOpenChange={(open) => !open && setIconRoom(null)}
        roomName={iconRoom?.name}
        currentIcon={iconRoom?.icon}
        currentColor={iconRoom?.icon_color}
        onSelect={(icon) => iconRoom && updateRoomMutation.mutate({ id: iconRoom.id, data: { icon } })}
        onSelectColor={(icon_color) => {
          if (!iconRoom) return;
          updateRoomMutation.mutate({ id: iconRoom.id, data: { icon_color } });
          setIconRoom(prev => (prev ? { ...prev, icon_color } : prev));
        }}
      />

      {/* Settings Dialog */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="max-w-xl max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Manage Chat Rooms</DialogTitle></DialogHeader>
          <div className="space-y-4">
            {chatRooms.map(room => {
              const RoomIcon = getRoomIcon(room.icon);
              return (
              <div key={room.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIconRoom(room)}
                    className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 transition-colors"
                    title={RoomIcon ? 'Change room icon' : 'Add room icon'}
                  >
                    {RoomIcon
                      ? <RoomIcon className="w-4 h-4" style={{ color: room.icon_color || getRoomColor(room, projects) || '#64748b' }} />
                      : <Plus className="w-4 h-4 text-slate-400" />}
                  </button>
                  <span className="text-sm font-medium text-slate-800">{room.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Select value={room.project_id ? 'project' : 'encore'}
                    onValueChange={val => updateRoomMutation.mutate({ id: room.id, data: { project_id: val === 'project' ? 'manual' : null } })}>
                    <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="encore">Encore</SelectItem>
                      <SelectItem value="project">Project</SelectItem>
                    </SelectContent>
                  </Select>
                  <button onClick={() => deleteRoomMutation.mutate(room.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-red-400 hover:text-red-600 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}