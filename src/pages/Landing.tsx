import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Sparkles, MessageSquare, FileText, Shield, ArrowRight, Zap, Brain, Target } from 'lucide-react';

export default function Landing() {
  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden">
        {/* Background Effects */}
        <div className="absolute inset-0">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-3xl animate-pulse" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-accent/20 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-pink-500/10 rounded-full blur-3xl" />
        </div>

        <div className="container mx-auto px-4 relative z-10">
          <div className="text-center max-w-4xl mx-auto">
            <div className="flex justify-center mb-8 animate-float">
              <div className="relative">
                <Sparkles className="h-20 w-20 text-primary" />
                <div className="absolute inset-0 blur-2xl bg-primary/40" />
              </div>
            </div>
            
            <h1 className="text-5xl md:text-7xl font-display font-bold mb-6 animate-fade-in">
              <span className="gradient-text">Your AI Career</span>
              <br />
              <span className="text-foreground">Companion</span>
            </h1>
            
            <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto animate-fade-in" style={{ animationDelay: '0.2s' }}>
              Get personalized career guidance, resume insights, and study recommendations 
              powered by advanced AI. Your path to success starts here.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center animate-fade-in" style={{ animationDelay: '0.4s' }}>
              <Link to="/auth?mode=signup">
                <Button size="lg" className="text-lg px-8 glow-coral group">
                  Get Started Free
                  <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
                </Button>
              </Link>
              <Link to="/auth">
                <Button size="lg" variant="outline" className="text-lg px-8 border-white/20 hover:bg-white/5">
                  Sign In
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Scroll Indicator */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
          <div className="w-6 h-10 rounded-full border-2 border-white/20 flex items-start justify-center p-2">
            <div className="w-1 h-3 bg-primary rounded-full animate-pulse" />
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-24 relative">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-4">
              Everything You Need to <span className="gradient-text">Succeed</span>
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Aspirex combines AI intelligence with career expertise to guide you towards your goals.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: Brain,
                title: 'AI Career Assistant',
                description: 'Get instant answers to career questions, interview prep, and professional development advice.',
                color: 'primary',
              },
              {
                icon: FileText,
                title: 'Resume Analysis',
                description: 'Upload your resume and receive AI-powered insights to improve your chances of landing your dream job.',
                color: 'accent',
              },
              {
                icon: Target,
                title: 'Study Guidance',
                description: 'Personalized recommendations for courses, certifications, and skills to enhance your career path.',
                color: 'pink',
              },
              {
                icon: MessageSquare,
                title: 'Real-time Chat',
                description: 'Seamless conversations with streaming responses for natural, flowing interactions.',
                color: 'primary',
              },
              {
                icon: Shield,
                title: 'Secure & Private',
                description: 'Your data is encrypted and protected. Only you have access to your conversations and documents.',
                color: 'accent',
              },
              {
                icon: Zap,
                title: 'Lightning Fast',
                description: 'Powered by cutting-edge AI models for instant, accurate responses to your questions.',
                color: 'pink',
              },
            ].map((feature, index) => (
              <Card 
                key={index} 
                className="glass hover-lift border-white/10 group"
                style={{ animationDelay: `${index * 0.1}s` }}
              >
                <CardContent className="p-6">
                  <div className={`inline-flex p-3 rounded-xl mb-4 ${
                    feature.color === 'primary' ? 'bg-primary/20' :
                    feature.color === 'accent' ? 'bg-accent/20' :
                    'bg-pink-500/20'
                  }`}>
                    <feature.icon className={`h-6 w-6 ${
                      feature.color === 'primary' ? 'text-primary' :
                      feature.color === 'accent' ? 'text-accent' :
                      'text-pink-500'
                    }`} />
                  </div>
                  <h3 className="text-xl font-display font-semibold mb-2 group-hover:text-primary transition-colors">
                    {feature.title}
                  </h3>
                  <p className="text-muted-foreground">
                    {feature.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-pink-500/10 to-accent/10" />
        <div className="container mx-auto px-4 relative z-10">
          <Card className="glass-strong border-white/10 p-12 text-center">
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-4">
              Ready to Accelerate Your <span className="gradient-text">Career?</span>
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto mb-8">
              Join thousands of professionals using Aspirex to navigate their career journey 
              with AI-powered insights and guidance.
            </p>
            <Link to="/auth?mode=signup">
              <Button size="lg" className="text-lg px-10 glow-coral animate-pulse-glow">
                Start Your Journey
                <Sparkles className="ml-2 h-5 w-5" />
              </Button>
            </Link>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 border-t border-white/10">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-6 w-6 text-primary" />
              <span className="font-display font-bold gradient-text">Aspirex</span>
            </div>
            <p className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} Aspirex. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
