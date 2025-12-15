import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { Users, MessageSquare, FileText, Shield, Loader2, Download } from 'lucide-react';

interface UserProfile {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
}

interface ChatMessage {
  id: string;
  user_id: string;
  role: string;
  content: string;
  created_at: string;
}

interface Resume {
  id: string;
  user_id: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  created_at: string;
}

export default function Admin() {
  const { isAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('users');

  useEffect(() => {
    if (!authLoading && !isAdmin) {
      toast.error('Access denied. Admin privileges required.');
      navigate('/');
    }
  }, [isAdmin, authLoading, navigate]);

  useEffect(() => {
    if (isAdmin) {
      loadData();
    }
  }, [isAdmin, activeTab]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'users') {
        const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        setUsers(data || []);
      } else if (activeTab === 'messages') {
        const { data, error } = await supabase.from('chat_messages').select('*').order('created_at', { ascending: false }).limit(100);
        if (error) throw error;
        setMessages(data || []);
      } else if (activeTab === 'resumes') {
        const { data, error } = await supabase.from('resumes').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        setResumes(data || []);
      }
    } catch (err) {
      console.error('Error loading data:', err);
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const downloadResume = async (resume: Resume) => {
    try {
      const { data, error } = await supabase.storage.from('resumes').download(resume.file_path);
      if (error) throw error;
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = resume.file_name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Failed to download resume');
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!isAdmin) return null;

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex items-center gap-3 mb-8">
        <Shield className="h-8 w-8 text-accent" />
        <h1 className="text-3xl font-display font-bold gradient-text">Admin Dashboard</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <Card className="glass border-white/10"><CardContent className="p-6"><div className="flex items-center gap-4"><div className="p-3 rounded-xl bg-primary/20"><Users className="h-6 w-6 text-primary" /></div><div><p className="text-2xl font-bold">{users.length}</p><p className="text-sm text-muted-foreground">Total Users</p></div></div></CardContent></Card>
        <Card className="glass border-white/10"><CardContent className="p-6"><div className="flex items-center gap-4"><div className="p-3 rounded-xl bg-accent/20"><MessageSquare className="h-6 w-6 text-accent" /></div><div><p className="text-2xl font-bold">{messages.length}</p><p className="text-sm text-muted-foreground">Chat Messages</p></div></div></CardContent></Card>
        <Card className="glass border-white/10"><CardContent className="p-6"><div className="flex items-center gap-4"><div className="p-3 rounded-xl bg-pink-500/20"><FileText className="h-6 w-6 text-pink-500" /></div><div><p className="text-2xl font-bold">{resumes.length}</p><p className="text-sm text-muted-foreground">Uploaded Resumes</p></div></div></CardContent></Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6 bg-muted/50">
          <TabsTrigger value="users" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Users className="h-4 w-4 mr-2" />Users</TabsTrigger>
          <TabsTrigger value="messages" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><MessageSquare className="h-4 w-4 mr-2" />Messages</TabsTrigger>
          <TabsTrigger value="resumes" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><FileText className="h-4 w-4 mr-2" />Resumes</TabsTrigger>
        </TabsList>

        {loading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : (
          <>
            <TabsContent value="users">
              <Card className="glass-strong border-white/10">
                <CardHeader><CardTitle>All Users</CardTitle><CardDescription>View all registered users</CardDescription></CardHeader>
                <CardContent>
                  <ScrollArea className="h-[500px]">
                    <div className="space-y-3">
                      {users.map((u) => (
                        <div key={u.id} className="flex items-center justify-between p-4 rounded-lg bg-muted/30 border border-white/5">
                          <div><p className="font-medium">{u.full_name || 'No name'}</p><p className="text-sm text-muted-foreground">{u.email}</p></div>
                          <p className="text-sm text-muted-foreground">Joined {new Date(u.created_at).toLocaleDateString()}</p>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="messages">
              <Card className="glass-strong border-white/10">
                <CardHeader><CardTitle>Chat History</CardTitle><CardDescription>View all chat messages (most recent 100)</CardDescription></CardHeader>
                <CardContent>
                  <ScrollArea className="h-[500px]">
                    <div className="space-y-3">
                      {messages.map((m) => (
                        <div key={m.id} className="p-4 rounded-lg bg-muted/30 border border-white/5">
                          <div className="flex items-center justify-between mb-2">
                            <span className={`px-2 py-0.5 rounded text-xs ${m.role === 'user' ? 'bg-primary/20 text-primary' : 'bg-accent/20 text-accent'}`}>{m.role}</span>
                            <span className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}</span>
                          </div>
                          <p className="text-sm line-clamp-3">{m.content}</p>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="resumes">
              <Card className="glass-strong border-white/10">
                <CardHeader><CardTitle>Uploaded Resumes</CardTitle><CardDescription>View and download user resumes</CardDescription></CardHeader>
                <CardContent>
                  <ScrollArea className="h-[500px]">
                    <div className="space-y-3">
                      {resumes.map((r) => (
                        <div key={r.id} className="flex items-center justify-between p-4 rounded-lg bg-muted/30 border border-white/5">
                          <div className="flex items-center gap-3">
                            <FileText className="h-8 w-8 text-accent" />
                            <div><p className="font-medium truncate max-w-[200px] sm:max-w-none">{r.file_name}</p><p className="text-sm text-muted-foreground">{formatFileSize(r.file_size)}</p></div>
                          </div>
                          <Button variant="ghost" size="icon" onClick={() => downloadResume(r)} className="text-muted-foreground hover:text-foreground"><Download className="h-4 w-4" /></Button>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
