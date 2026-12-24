import React, { useState, useEffect } from 'react';
import { Box, Typography, Tabs, Tab } from '@mui/material';
import { Group as GroupIcon, PersonAdd as PersonAddIcon, History as HistoryIcon } from '@mui/icons-material';
import ActionButton from '../components/common/ActionButton';
import { usersApi } from '@/api/users.api';
import { AppUser } from '@/api/auth.api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { UserPlus, Users, Edit2, Trash2, Mail, Shield, Calendar, UserCog } from 'lucide-react';

const AVAILABLE_MODULES = [
  { id: 'database', label: 'Demand & Generation Data' },
  { id: 'markets', label: 'IEX Market' },
  { id: 'resource-center', label: 'Resource Center' },
  { id: 'market-operations', label: 'Market Operations' },
  { id: 'savings-calculator', label: 'Savings Calculator' },
  { id: 'savings-calculator-new', label: 'Savings Calculator (New)' },
  { id: 'uttarakhand-saving-calc', label: 'Uttarakhand Saving Calc' },
  { id: 'forecast', label: 'Forecast Analytics' },
  { id: 'market-recommendation', label: 'Market Recommendation' },
  { id: 'api-logs', label: 'API Logs' },
  { id: 'user-management', label: 'User Management' },
  { id: 'trader-performance', label: 'Trader Performance' },
  { id: 'trader-performance-daily', label: 'Trader Performance Daily' },
  { id: 'upsldc-mea', label: 'UPSLDC OA MEA Monitor' },
  { id: 'deep-portal', label: 'DEEP Portal Results' },
];

export default function UserManagementPage() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  
  const [activeTab, setActiveTab] = useState<'users' | 'audit'>('users');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form State
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'CLIENT' | 'SUPER_ADMIN'>('CLIENT');
  const [hiddenModules, setHiddenModules] = useState<string[]>(AVAILABLE_MODULES.map(m => m.id));
  const [readOnlyModules, setReadOnlyModules] = useState<string[]>([]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const data = await usersApi.getAllUsers();
      setUsers(data);
    } catch (error: any) {
      toast.error('Failed to fetch users', { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const fetchAuditLogs = async () => {
    try {
      setLoadingAudit(true);
      const data = await usersApi.getAuditLogs();
      setAuditLogs(data);
    } catch (error: any) {
      toast.error('Failed to fetch audit logs', { description: error.message });
    } finally {
      setLoadingAudit(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'users') fetchUsers();
    else if (activeTab === 'audit') fetchAuditLogs();
  }, [activeTab]);

  const openAddModal = () => {
    setEditingUser(null);
    setUsername('');
    setEmail('');
    setRole('CLIENT');
    setHiddenModules(AVAILABLE_MODULES.map(m => m.id)); // Default: all hidden
    setReadOnlyModules([]);
    setIsModalOpen(true);
  };

  const openEditModal = (user: AppUser) => {
    setEditingUser(user);
    setUsername(user.username);
    setEmail(user.email);
    setRole(user.role);
    setHiddenModules(user.hiddenModules || []);
    setReadOnlyModules(user.readOnlyModules || []);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this user?')) return;
    try {
      await usersApi.deleteUser(id);
      toast.success('User deleted successfully');
      fetchUsers();
    } catch (error: any) {
      toast.error('Failed to delete user', { description: error.message });
    }
  };

  const handleSubmit = async () => {
    try {
      setIsSaving(true);
      if (editingUser) {
        const payload: any = { username, email, role, hiddenModules, readOnlyModules };
        await usersApi.updateUser(editingUser.id, payload);
        toast.success('User updated successfully');
      } else {
        await usersApi.createUser({ username, email, role, hiddenModules, readOnlyModules } as any);
        toast.success('User created successfully');
      }
      setIsModalOpen(false);
      fetchUsers();
    } catch (error: any) {
      toast.error('Failed to save user', { description: error.response?.data?.message || error.message });
    } finally {
      setIsSaving(false);
    }
  };



  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#0B2149] p-6 sm:p-8 md:p-10">
      <div className="container mx-auto max-w-7xl space-y-6">
        {/* Title Box */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 flex items-center justify-between">
          <div className="flex items-center gap-5">
            <div className="bg-blue-50 text-blue-600 p-4 rounded-xl flex items-center justify-center w-16 h-16 shadow-inner">
              <GroupIcon fontSize="large" />
            </div>
            <div>
              <Typography variant="h1" sx={{ color: '#0F172A', fontWeight: 600, fontSize: '22px', letterSpacing: '-0.5px', mb: 0.5 }}>
                User Management
              </Typography>
              <Typography variant="body2" sx={{ color: '#64748B' }}>
                Manage system access, assign administrative roles, and configure user permissions.
              </Typography>
            </div>
          </div>

          <div>
            {activeTab === 'users' && (
              <button 
                onClick={openAddModal}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-full px-6 py-2.5 text-sm font-medium flex items-center transition-all shadow-sm hover:shadow whitespace-nowrap"
              >
                <span className="mr-2 text-lg leading-none">+</span> Add New User
              </button>
            )}
          </div>
        </div>

        {/* Main Content Box */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
          {/* Header row (Tabs + Filters) */}
          <div className="border-b border-gray-200 px-4 pt-4 flex items-center justify-between flex-wrap gap-4">
            <div className="flex gap-6">
              <button 
                className={`pb-3 font-semibold text-sm flex items-center gap-2 border-b-2 ${activeTab === 'users' ? 'border-[#4379EE] text-[#4379EE]' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                onClick={() => setActiveTab('users')}
              >
                <GroupIcon fontSize="small" /> Users
              </button>
              <button 
                className={`pb-3 font-semibold text-sm flex items-center gap-2 border-b-2 ${activeTab === 'audit' ? 'border-[#4379EE] text-[#4379EE]' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                onClick={() => setActiveTab('audit')}
              >
                <HistoryIcon fontSize="small" /> Audit Trail
              </button>
            </div>

            <div className="flex items-center gap-3 pb-3">
              <div className="relative">
                <input 
                  type="text" 
                  placeholder="Search" 
                  className="pl-3 pr-8 py-1.5 border border-gray-300 rounded-md text-sm outline-none focus:border-[#4379EE] w-48"
                />
                <svg className="w-4 h-4 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              </div>
              <select className="border border-gray-300 rounded-md text-sm outline-none focus:border-[#4379EE] px-3 py-1.5 bg-white text-gray-600 appearance-none pr-8 relative cursor-pointer" style={{backgroundImage: 'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%23666%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right .7rem top 50%', backgroundSize: '.65rem auto'}}>
                <option value="">Filter by Role</option>
                <option value="ADMIN">Admin</option>
                <option value="CLIENT">Client</option>
              </select>
            </div>
          </div>

          {/* Table Area */}
          <div className="flex-1 overflow-auto">
            {activeTab === 'users' ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#F8FAFC] border-b border-gray-200">
                    <TableHead className="w-12 text-center"><Checkbox className="rounded-sm border-gray-300 text-[#4379EE]" /></TableHead>
                    <TableHead className="font-semibold text-gray-700 py-3">User</TableHead>
                    <TableHead className="font-semibold text-gray-700 py-3">Contact</TableHead>
                    <TableHead className="font-semibold text-gray-700 py-3">Access Level</TableHead>
                    <TableHead className="font-semibold text-gray-700 py-3">Joined Date</TableHead>
                    <TableHead className="font-semibold text-gray-700 py-3 text-right pr-6">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-gray-500">Loading...</TableCell>
                    </TableRow>
                  ) : users.filter(user => user.role !== 'SUPER_ADMIN').length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-gray-500">No users found</TableCell>
                    </TableRow>
                  ) : (
                    users.filter(user => user.role !== 'SUPER_ADMIN').map((user, idx) => {
                      const colors = ['bg-[#C4B5FD] text-[#4C1D95]', 'bg-[#F9A8D4] text-[#831843]', 'bg-[#86EFAC] text-[#14532D]', 'bg-[#93C5FD] text-[#1E3A8A]', 'bg-[#FCD34D] text-[#78350F]'];
                      const colorClass = colors[idx % colors.length];
                      
                      return (
                      <TableRow key={user.id} className="hover:bg-gray-50 border-b border-gray-100">
                        <TableCell className="w-12 text-center"><Checkbox className="rounded-sm border-gray-300 text-[#4379EE]" /></TableCell>
                        <TableCell className="font-medium text-gray-800">
                          <div className="flex items-center gap-3">
                            <div className={`w-7 h-7 rounded-md flex items-center justify-center font-bold text-xs uppercase ${colorClass}`}>
                              {user.username.slice(0, 2)}
                            </div>
                            {user.username}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2 text-gray-600 text-sm">
                            <Mail className="h-3.5 w-3.5 text-gray-400" />
                            {user.email}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className={`text-[11px] font-bold px-3 py-1 rounded-full uppercase ${user.role === 'ADMIN' ? 'bg-[#4ADE80] text-white' : 'bg-[#4379EE] text-white'}`}>
                            {user.role}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2 text-gray-600 text-sm">
                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                            {new Date(user.createdAt || '').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                          </div>
                        </TableCell>
                        <TableCell className="text-right pr-6">
                          <div className="flex justify-end gap-3 text-gray-500">
                            <button className="hover:text-blue-600 transition-colors" onClick={() => openEditModal(user)}>
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button className="hover:text-red-600 transition-colors" onClick={() => handleDelete(user.id)}>
                              <Trash2 className="h-4 w-4" />
                            </button>
                            <button className="hover:text-green-600 transition-colors">
                              <UserCog className="h-4 w-4" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )})
                  )}
                </TableBody>
              </Table>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#F8FAFC] border-b border-gray-200">
                    <TableHead className="font-semibold text-gray-700 py-3 pl-6">Timestamp</TableHead>
                    <TableHead className="font-semibold text-gray-700 py-3">Action By</TableHead>
                    <TableHead className="font-semibold text-gray-700 py-3">Action</TableHead>
                    <TableHead className="font-semibold text-gray-700 py-3">Target User</TableHead>
                    <TableHead className="font-semibold text-gray-700 py-3">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingAudit ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-gray-500">Loading audit logs...</TableCell>
                    </TableRow>
                  ) : auditLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-gray-500">No audit logs found</TableCell>
                    </TableRow>
                  ) : (
                    auditLogs.map(log => (
                      <TableRow key={log.id} className="hover:bg-gray-50 border-b border-gray-100">
                        <TableCell className="text-gray-600 text-sm pl-6 whitespace-nowrap">
                          {new Date(log.timestamp).toLocaleString()}
                        </TableCell>
                        <TableCell className="font-medium text-gray-800 text-sm">
                          {log.performedBy}
                        </TableCell>
                        <TableCell>
                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded uppercase ${log.action === 'DELETE' ? 'bg-red-100 text-red-700' : log.action === 'CREATE' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                            {log.action}
                          </span>
                        </TableCell>
                        <TableCell className="font-medium text-gray-800 text-sm">
                          {log.targetUser}
                        </TableCell>
                        <TableCell>
                          <pre className="text-[11px] text-gray-500 whitespace-pre-wrap max-w-xs break-words">
                            {JSON.stringify(log.changes, null, 2)}
                          </pre>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            )}
          </div>

          {/* Pagination Footer */}
          {activeTab === 'users' && (
            <div className="border-t border-gray-200 px-6 py-3 flex items-center justify-end gap-4 text-sm text-gray-600">
              <div>
                Showing {users.filter(u => u.role !== 'SUPER_ADMIN').length} of {users.filter(u => u.role !== 'SUPER_ADMIN').length} users
              </div>
              <div className="flex items-center gap-1">
                <button className="w-7 h-7 flex items-center justify-center border border-gray-300 rounded text-gray-400 bg-white" disabled>|<span className="sr-only">First</span></button>
                <button className="w-7 h-7 flex items-center justify-center border border-gray-300 rounded text-gray-400 bg-white" disabled>&lt;</button>
                <button className="w-7 h-7 flex items-center justify-center border border-gray-300 rounded text-gray-400 bg-white" disabled>&gt;</button>
                <button className="w-7 h-7 flex items-center justify-center border border-gray-300 rounded text-gray-400 bg-white" disabled>&gt;|</button>
              </div>
            </div>
          )}
        </div>

        <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
          <DialogContent className="bg-white sm:max-w-2xl p-0 overflow-hidden border-none shadow-2xl rounded-2xl">
            <DialogHeader className="px-8 pt-8 pb-4 bg-gray-50/80 border-b border-gray-100">
              <DialogTitle className="text-2xl font-semibold text-[#0B2149]">
                {editingUser ? 'Edit User' : 'Add New User'}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-6 p-8 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="username" className="text-[#0B2149] font-medium">Username</Label>
                  <Input id="username" className="border-gray-200 focus-visible:ring-blue-500 rounded-lg shadow-sm" value={username} onChange={e => setUsername(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-[#0B2149] font-medium">Email</Label>
                  <Input id="email" type="email" className="border-gray-200 focus-visible:ring-blue-500 rounded-lg shadow-sm" value={email} onChange={e => setEmail(e.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="role" className="text-[#0B2149] font-medium">Role</Label>
                <Select value={role} onValueChange={(v: 'SUPER_ADMIN'|'ADMIN'|'CLIENT') => setRole(v)}>
                  <SelectTrigger className="border-gray-200 focus:ring-blue-500 rounded-lg shadow-sm">
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    {(editingUser?.role === 'SUPER_ADMIN') && (
                      <SelectItem value="SUPER_ADMIN">SUPER_ADMIN</SelectItem>
                    )}
                    <SelectItem value="ADMIN">ADMIN</SelectItem>
                    <SelectItem value="CLIENT">CLIENT</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {role !== 'SUPER_ADMIN' && (
                <div className="space-y-4 pt-4 border-t border-gray-100">
                  <Label className="text-[#0B2149] font-semibold text-base">Allowed Services (Modules)</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {AVAILABLE_MODULES.map((mod) => {
                      let currentAccess = 'none';
                      if (!hiddenModules.includes(mod.id)) {
                        if (readOnlyModules.includes(mod.id)) {
                          currentAccess = 'view';
                        } else if (readOnlyModules.includes(`${mod.id}-nodelete`)) {
                          currentAccess = 'edit_no_delete';
                        } else {
                          currentAccess = 'edit';
                        }
                      }
                      
                      const isNone = currentAccess === 'none';
                      
                      return (
                        <div key={mod.id} className={`flex flex-col space-y-2 p-4 rounded-xl border transition-colors ${isNone ? 'bg-gray-50 border-gray-200' : 'bg-blue-50/50 border-blue-200 shadow-sm'}`}>
                          <Label className={`font-medium text-sm ${isNone ? 'text-gray-500' : 'text-[#0B2149]'}`}>{mod.label}</Label>
                          <Select
                            value={currentAccess}
                            onValueChange={(val: 'none' | 'view' | 'edit' | 'edit_no_delete') => {
                              let newHidden = [...hiddenModules];
                              let newReadOnly = [...readOnlyModules];
                              
                              newHidden = newHidden.filter(id => id !== mod.id);
                              newReadOnly = newReadOnly.filter(id => id !== mod.id && id !== `${mod.id}-nodelete`);
                              
                              if (val === 'none') {
                                newHidden.push(mod.id);
                              } else if (val === 'view') {
                                newReadOnly.push(mod.id);
                              } else if (val === 'edit_no_delete') {
                                newReadOnly.push(`${mod.id}-nodelete`);
                              }
                              
                              setHiddenModules(newHidden);
                              setReadOnlyModules(newReadOnly);
                            }}
                          >
                            <SelectTrigger className={`h-9 text-xs rounded-lg ${isNone ? 'bg-white text-gray-500' : 'bg-white text-[#4379EE] font-medium border-blue-200'}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">No Access</SelectItem>
                              <SelectItem value="view">View Only</SelectItem>
                              {mod.id === 'savings-calculator' && (
                                <SelectItem value="edit_no_delete">View, Edit & No Delete</SelectItem>
                              )}
                              <SelectItem value="edit">View & Edit</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <DialogFooter className="px-8 py-5 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3 sm:space-x-0">
              <Button variant="outline" className="rounded-lg text-gray-600 border-gray-300 hover:bg-gray-100 px-6" onClick={() => setIsModalOpen(false)} disabled={isSaving}>Cancel</Button>
              <Button className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-8 shadow-sm" onClick={handleSubmit} disabled={isSaving}>{isSaving ? 'Saving...' : 'Save'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );

}
