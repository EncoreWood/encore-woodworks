import { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, Search, Users, X } from 'lucide-react';

// Who belongs to a chat room. Phone pushes for a room go only to the people
// listed here, so this is the one place that decides who hears about a message.
export default function ChatEmployees({ open, onOpenChange, room }) {
  const queryClient = useQueryClient();
  const [members, setMembers] = useState([]);
  const [showPicker, setShowPicker] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setMembers(Array.isArray(room?.employees) ? room.employees : []);
    setShowPicker(false);
    setSearch('');
  }, [room?.id, open]);

  const { data: employees = [] } = useQuery({
    queryKey: ['employees'],
    queryFn: () => base44.entities.Employee.list(),
    enabled: open,
  });

  // Active staff, one row per login email
  const staff = useMemo(() => {
    const byEmail = new Map();
    (employees || []).forEach((emp) => {
      if (!emp || emp.archived === true) return;
      const email = (emp.user_email || emp.email || '').trim().toLowerCase();
      if (!email || byEmail.has(email)) return;
      byEmail.set(email, { email, name: emp.full_name || email });
    });
    return [...byEmail.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [employees]);

  const nameFor = (email) => staff.find((s) => s.email === email)?.name || email;

  const saveMutation = useMutation({
    mutationFn: (next) => base44.entities.ChatRoom.update(room.id, { employees: next }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['chatRooms'] }),
  });

  const save = (next) => {
    setMembers(next);
    saveMutation.mutate(next);
  };

  const addMember = (email) => {
    if (!members.includes(email)) save([...members, email]);
    setSearch('');
    setShowPicker(false);
  };

  const removeMember = (email) => save(members.filter((e) => e !== email));

  const needle = search.trim().toLowerCase();
  const available = staff.filter(
    (s) =>
      !members.includes(s.email) &&
      (!needle || s.name.toLowerCase().includes(needle) || s.email.includes(needle))
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-500" />
            Members{room?.name ? ` — ${room.name}` : ''}
          </DialogTitle>
        </DialogHeader>

        <p className="text-xs text-slate-500">
          Phone pushes for this room go only to these people. A room with no members sends no push.
        </p>

        <div className="space-y-1.5">
          {members.length === 0 ? (
            <p className="text-sm text-slate-400 py-3">No members yet — nobody gets a push for this room.</p>
          ) : (
            members.map((email) => (
              <div key={email} className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 rounded-lg">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{nameFor(email)}</p>
                  <p className="text-[11px] text-slate-400 truncate">{email}</p>
                </div>
                <button
                  onClick={() => removeMember(email)}
                  className="p-1 text-slate-400 hover:text-red-600 flex-shrink-0"
                  title="Remove from room"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>

        {showPicker ? (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="flex items-center gap-2 px-2 py-1.5 border-b border-slate-200 bg-slate-50">
              <Search className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
              <Input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff"
                className="h-7 border-0 bg-transparent shadow-none text-sm px-0 focus-visible:ring-0"
              />
              <button onClick={() => { setShowPicker(false); setSearch(''); }} className="text-slate-400 hover:text-slate-600">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto">
              {available.length === 0 ? (
                <p className="text-xs text-slate-400 px-3 py-3">Every active staff member is already in this room.</p>
              ) : (
                available.map((s) => (
                  <button
                    key={s.email}
                    onClick={() => addMember(s.email)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-amber-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800 truncate">{s.name}</p>
                      <p className="text-[11px] text-slate-400 truncate">{s.email}</p>
                    </div>
                    <Plus className="w-4 h-4 text-slate-400 flex-shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <Button
            variant="outline"
            onClick={() => setShowPicker(true)}
            className="w-full justify-start text-sm"
          >
            <Plus className="w-4 h-4 mr-1" /> Add member
          </Button>
        )}

        {saveMutation.isError && (
          <p className="text-xs text-red-600">Could not save the member list. Try again.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}