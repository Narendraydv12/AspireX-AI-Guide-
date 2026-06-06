import { useState, useRef, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { Send, Sparkles, User, Loader2, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export default function Chat() {
  const { user, session } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (user) {
      loadChatHistory();
    }
  }, [user]);

  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]');
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, [messages]);

  const loadChatHistory = async () => {
    try {
      const { data, error } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: true });

      if (error) throw error;
      const typedData = (data || []).map(m => ({
        ...m,
        role: m.role as 'user' | 'assistant'
      }));
      setMessages(typedData);
    } catch (err) {
      console.error('Error loading chat history:', err);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const saveMessage = async (role: 'user' | 'assistant', content: string) => {
    if (!user) return null;
    
    const { data, error } = await supabase
      .from('chat_messages')
      .insert({ user_id: user.id, role, content })
      .select()
      .single();

    if (error) {
      console.error('Error saving message:', error);
      return null;
    }
    return { ...data, role: data.role as 'user' | 'assistant' };
  };

  const clearHistory = async () => {
    if (!user) return;
    try {
      const { error } = await supabase
        .from('chat_messages')
        .delete()
        .eq('user_id', user.id);
      if (error) throw error;
      setMessages([]);
      toast.success('Chat history cleared');
    } catch (err) {
      toast.error('Failed to clear history');
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading || !user) return;

    const userMessage = input.trim();
    setInput('');
    setIsLoading(true);

    const savedUserMsg = await saveMessage('user', userMessage);
    if (savedUserMsg) {
      setMessages(prev => [...prev, savedUserMsg]);
    }

    const tempId = `temp-${Date.now()}`;
    setMessages(prev => [...prev, {
      id: tempId,
      role: 'assistant' as const,
      content: '',
      created_at: new Date().toISOString(),
    }]);

    try {
      // Send the signed-in user's access token (NOT the public anon key) so the
      // edge function can authenticate the caller and apply per-user rate limits.
      const accessToken = session?.access_token;
      if (!accessToken) {
        toast.error('Your session expired. Please sign in again.');
        setMessages(prev => prev.filter(m => m.id !== tempId));
        return;
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/career-chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
            'apikey': import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({
            messages: messages.map(m => ({ role: m.role, content: m.content })),
            userMessage,
          }),
        }
      );

      if (response.status === 401) {
        toast.error('Your session expired. Please sign in again.');
        setMessages(prev => prev.filter(m => m.id !== tempId));
        return;
      }

      if (response.status === 429) {
        toast.error('Rate limit exceeded. Please try again later.');
        setMessages(prev => prev.filter(m => m.id !== tempId));
        return;
      }

      if (response.status === 402) {
        toast.error('Please add credits to continue using AI features.');
        setMessages(prev => prev.filter(m => m.id !== tempId));
        return;
      }

      if (!response.ok || !response.body) {
        throw new Error('Failed to get response');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let assistantContent = '';
      let textBuffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        textBuffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf('\n')) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);

          if (line.endsWith('\r')) line = line.slice(0, -1);
          if (line.startsWith(':') || line.trim() === '') continue;
          if (!line.startsWith('data: ')) continue;

          const jsonStr = line.slice(6).trim();
          if (jsonStr === '[DONE]') break;

          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) {
              assistantContent += content;
              setMessages(prev => 
                prev.map(m => m.id === tempId ? { ...m, content: assistantContent } : m)
              );
            }
          } catch {
            textBuffer = line + '\n' + textBuffer;
            break;
          }
        }
      }

      const savedAssistantMsg = await saveMessage('assistant', assistantContent);
      if (savedAssistantMsg) {
        setMessages(prev => prev.map(m => m.id === tempId ? savedAssistantMsg : m));
      }
    } catch (err) {
      console.error('Chat error:', err);
      toast.error('Failed to send message. Please try again.');
      setMessages(prev => prev.filter(m => m.id !== tempId));
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (isLoadingHistory) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col">
      <div className="flex items-center justify-between p-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Sparkles className="h-6 w-6 text-primary" />
            <div className="absolute inset-0 blur-lg bg-primary/30" />
          </div>
          <div>
            <h1 className="font-display font-bold text-lg">Career Assistant</h1>
            <p className="text-xs text-muted-foreground">AI-powered career & study guidance</p>
          </div>
        </div>
        {messages.length > 0 && (
          <Button variant="ghost" size="sm" onClick={clearHistory} className="text-muted-foreground hover:text-destructive">
            <Trash2 className="h-4 w-4 mr-2" />
            Clear History
          </Button>
        )}
      </div>

      <ScrollArea ref={scrollAreaRef} className="flex-1 p-4">
        <div className="max-w-3xl mx-auto space-y-4">
          {messages.length === 0 ? (
            <div className="text-center py-12">
              <div className="inline-flex p-4 rounded-full bg-primary/20 mb-4">
                <Sparkles className="h-8 w-8 text-primary" />
              </div>
              <h2 className="text-xl font-display font-semibold mb-2">Welcome to Aspirex</h2>
              <p className="text-muted-foreground max-w-md mx-auto mb-6">
                I'm your AI career assistant. Ask me about career development, job interviews, resume tips, or study recommendations!
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                {['How do I prepare for a tech interview?', 'What skills should I learn for data science?', 'How can I improve my resume?'].map((s, i) => (
                  <Button key={i} variant="outline" size="sm" className="border-white/20 hover:bg-white/5" onClick={() => { setInput(s); textareaRef.current?.focus(); }}>
                    {s}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => (
              <div key={message.id} className={cn('flex gap-3 animate-fade-in', message.role === 'user' ? 'justify-end' : 'justify-start')}>
                {message.role === 'assistant' && (
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center">
                    <Sparkles className="h-4 w-4 text-accent" />
                  </div>
                )}
                <Card className={cn('max-w-[80%] p-4', message.role === 'user' ? 'bg-primary/20 border-primary/30' : 'glass border-white/10')}>
                  <p className="text-sm whitespace-pre-wrap">{message.content || '...'}</p>
                </Card>
                {message.role === 'user' && (
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                    <User className="h-4 w-4 text-primary" />
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </ScrollArea>

      <div className="p-4 border-t border-white/10">
        <div className="max-w-3xl mx-auto flex gap-3">
          <Textarea ref={textareaRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} placeholder="Ask about careers, interviews, resumes, or study tips..." className="min-h-[60px] max-h-[200px] resize-none bg-muted/50 border-white/10 focus:border-primary" disabled={isLoading} />
          <Button onClick={sendMessage} disabled={!input.trim() || isLoading} className="h-auto px-6 glow-coral">
            {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
