import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { FileText, Upload, Trash2, Download, Loader2, Sparkles, ArrowRight } from 'lucide-react';
import { useResumes, useInvalidate } from '@/hooks/useAppData';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResumeInsights = any;

interface Resume {
  id: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  insights: ResumeInsights | null;
  ats_score: number | null;
  analyzed_at: string | null;
  created_at: string;
}

export default function Profile() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, isLoading: loading } = useResumes();
  const resumes = (data ?? []) as Resume[];
  const inv = useInvalidate();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (!allowedTypes.includes(file.type)) { toast.error('Please upload a PDF or DOC/DOCX file'); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error('File size must be less than 10MB'); return; }
    setUploading(true);
    try {
      const filePath = `${user.id}/${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage.from('resumes').upload(filePath, file);
      if (uploadError) throw uploadError;
      const { error: insertError } = await supabase
        .from('resumes')
        .insert({ user_id: user.id, file_name: file.name, file_path: filePath, file_type: file.type, file_size: file.size });
      if (insertError) throw insertError;
      toast.success('Resume uploaded');
      inv.resumes();
    } catch (err) {
      console.error('Upload error:', err);
      toast.error('Failed to upload resume');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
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
    } catch { toast.error('Failed to download resume'); }
  };

  const deleteResume = async (resume: Resume) => {
    try {
      const { error: storageError } = await supabase.storage.from('resumes').remove([resume.file_path]);
      if (storageError) throw storageError;
      const { error: dbError } = await supabase.from('resumes').delete().eq('id', resume.id);
      if (dbError) throw dbError;
      toast.success('Resume deleted');
      inv.resumes();
    } catch { toast.error('Failed to delete resume'); }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  if (loading) {
    return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-grid bg-grid-fade opacity-40" />
      </div>

      <div className="container mx-auto max-w-4xl px-4 py-10">
        <header className="mb-10">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-primary">Résumé</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold md:text-5xl">Your résumés</h1>
          <p className="mt-1 text-muted-foreground">Upload, analyze, and tailor your résumé. Skills auto-fill from analysis.</p>
        </header>

        <div className="rounded-2xl border border-white/10 p-6 md:p-7">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-dashed border-white/15 bg-white/[0.02] py-7 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-60"
          >
            {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
            Upload a résumé — PDF or DOC, up to 10MB
          </button>

          {resumes.length > 0 ? (
            <div className="mt-5 space-y-3">
              {resumes.map((resume) => (
                <div key={resume.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 p-4">
                  <button onClick={() => navigate(`/resume/${resume.id}`)} className="flex min-w-0 items-center gap-3 text-left">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/[0.04]">
                      <FileText className="h-5 w-5 text-primary" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{resume.file_name}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                        <span>{formatFileSize(resume.file_size)} · {new Date(resume.created_at).toLocaleDateString()}</span>
                        {resume.ats_score != null
                          ? <span className="rounded bg-primary/10 px-1.5 py-0.5 text-primary">ATS {resume.ats_score}/100</span>
                          : <span className="rounded bg-white/[0.04] px-1.5 py-0.5">Not analyzed</span>}
                      </p>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                    <Button size="sm" onClick={() => navigate(`/resume/${resume.id}`)} className="h-9 font-semibold glow-coral">
                      <Sparkles className="h-4 w-4 sm:mr-1.5" />
                      <span className="hidden sm:inline">{resume.insights ? 'View analysis' : 'Analyze'}</span>
                      <ArrowRight className="ml-1 hidden h-3.5 w-3.5 sm:inline" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => downloadResume(resume)} className="text-muted-foreground hover:text-foreground">
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => deleteResume(resume)} className="text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed border-white/10 py-12 text-center">
              <FileText className="mx-auto h-10 w-10 text-muted-foreground/40" />
              <p className="mt-3 font-medium">No résumé yet</p>
              <p className="text-sm text-muted-foreground">Upload a PDF to unlock your ATS score, keyword analysis, and a cover letter.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
