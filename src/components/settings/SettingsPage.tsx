import { useEffect, useRef, useState } from 'react';
import { Search, ChevronLeft, Film } from 'lucide-react';
import { MemoryRouter, Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { SettingsSidebar, SETTINGS_SECTIONS } from './SettingsSidebar';
import { AppearanceSettings } from './sections/AppearanceSettings';
import { SearchEngineSettings } from './sections/SearchEngineSettings';
import { StartupSettings } from './sections/StartupSettings';
import { PrivacySettings } from './sections/PrivacySettings';
import { LanguageSettings } from './sections/LanguageSettings';
import { PasswordsSettings } from './sections/PasswordsSettings';
import { AutofillSettings } from './sections/AutofillSettings';
import { DownloadsSettings } from './sections/DownloadsSettings';
import { PerformanceSettings } from './sections/PerformanceSettings';
import { AccessibilitySettings } from './sections/AccessibilitySettings';
import { SystemSettings } from './sections/SystemSettings';
import { AboutSection } from './sections/AboutSection';
import { ProfilesSection } from './sections/ProfilesSection';
import { AISettings } from './sections/AISettings';
import { SafetyCheck } from './sections/SafetyCheck';
import { SecurityDiagnostics } from './sections/SecurityDiagnostics';
import { SiteSettings } from './sections/SiteSettings';
import { SiteSettingsList } from './sections/SiteSettingsList';
import { AllSitesList } from './sections/AllSitesList';
import { SiteSettingsDetail } from './sections/SiteSettingsDetail';
import { MediaSettings } from './sections/MediaSettings';
import { SyncStatusPanel } from './sections/SyncStatusPanel';
import { Web3Settings } from './sections/Web3Settings';
import { HardwareSettings } from './sections/HardwareSettings';
import { ResetSettings } from './sections/ResetSettings';
import { ImportWizard } from '@/components/import/ImportWizard';
import { cn } from '@/lib/cn';

interface SettingsPageProps {
  route: string; // e.g. "settings/appearance"
}

export function SettingsPage({ route }: SettingsPageProps) {
  // Map chrome://settings/xxx to /xxx for MemoryRouter
  const initialPath = '/' + (route.split('/').slice(1).join('/') || '');

  return (
    <MemoryRouter initialEntries={[initialPath]} key={route}>
      <SettingsLayout />
    </MemoryRouter>
  );
}

function SettingsLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchQuery, setSearchQuery] = useState('');
  const contentRef = useRef<HTMLDivElement>(null);

  // Sync sidebar active state from location
  const activeSection = location.pathname.split('/')[1] || 'appearance';

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname]);

  return (
    <div className="flex h-full bg-surface text-text-primary">
      <SettingsSidebar active={activeSection} onChange={(id) => navigate(`/${id}`)} />

      <div ref={contentRef} className="flex-1 min-w-0 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-10 py-10">
          <div className="relative mb-10">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search settings"
              className="w-full h-12 pl-11 pr-4 rounded-xl bg-surface-elevated shadow-soft-sm
                text-sm outline-none transition
                focus:ring-4 focus:ring-accent-500/10 focus:shadow-soft-md"
            />
          </div>

          <Routes>
            <Route path="/appearance" element={<SectionWrapper id="appearance" searchQuery={searchQuery}><AppearanceSettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/search" element={<SectionWrapper id="search" searchQuery={searchQuery}><SearchEngineSettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/startup" element={<SectionWrapper id="startup" searchQuery={searchQuery}><StartupSettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/privacy" element={<SectionWrapper id="privacy" searchQuery={searchQuery}><PrivacySettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/privacy/safety-check" element={<SectionWrapper id="privacy" searchQuery={searchQuery}><SafetyCheck /></SectionWrapper>} />
            <Route path="/privacy/diagnostics" element={<SectionWrapper id="privacy" searchQuery={searchQuery}><SecurityDiagnostics /></SectionWrapper>} />
            <Route path="/privacy/site-settings" element={<SectionWrapper id="privacy" searchQuery={searchQuery}><SiteSettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/privacy/site-settings/all" element={<SectionWrapper id="privacy" searchQuery={searchQuery}><AllSitesList searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/privacy/site-settings/site/:origin" element={<SectionWrapper id="privacy" searchQuery={searchQuery}><SiteSettingsDetail /></SectionWrapper>} />
            <Route path="/privacy/site-settings/:permissionId" element={<SectionWrapper id="privacy" searchQuery={searchQuery}><SiteSettingsList /></SectionWrapper>} />
            <Route path="/languages" element={<SectionWrapper id="languages" searchQuery={searchQuery}><LanguageSettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/passwords" element={<SectionWrapper id="passwords" searchQuery={searchQuery}><PasswordsSettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/autofill" element={<SectionWrapper id="autofill" searchQuery={searchQuery}><AutofillSettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/downloads" element={<SectionWrapper id="downloads" searchQuery={searchQuery}><DownloadsSettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/performance" element={<SectionWrapper id="performance" searchQuery={searchQuery}><PerformanceSettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/accessibility" element={<SectionWrapper id="accessibility" searchQuery={searchQuery}><AccessibilitySettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/web3" element={<SectionWrapper id="web3" searchQuery={searchQuery}><Web3Settings /></SectionWrapper>} />
            <Route path="/hardware" element={<SectionWrapper id="hardware" searchQuery={searchQuery}><HardwareSettings /></SectionWrapper>} />
            <Route path="/system" element={<SectionWrapper id="system" searchQuery={searchQuery}><SystemSettings /></SectionWrapper>} />
            <Route path="/sync" element={<SectionWrapper id="sync" searchQuery={searchQuery}><SyncStatusPanel /></SectionWrapper>} />
            <Route path="/media" element={<SectionWrapper id="media" searchQuery={searchQuery}><MediaSettings /></SectionWrapper>} />
            <Route path="/reset" element={<SectionWrapper id="reset" searchQuery={searchQuery}><ResetSettings /></SectionWrapper>} />
            <Route path="/profiles" element={<SectionWrapper id="profiles" searchQuery={searchQuery}><ProfilesSection searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/ai" element={<SectionWrapper id="ai" searchQuery={searchQuery}><AISettings searchQuery={searchQuery} /></SectionWrapper>} />
            <Route path="/import" element={<SectionWrapper id="import" searchQuery={searchQuery}><ImportWizard /></SectionWrapper>} />
            <Route path="/about" element={<SectionWrapper id="about" searchQuery={searchQuery}><AboutSection /></SectionWrapper>} />
            <Route path="/" element={<Navigate to="/appearance" replace />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}

function SectionWrapper({ id, children }: { id: string; searchQuery: string; children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const isSubpage = location.pathname.split('/').length > 2;

  return (
    <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
      {isSubpage ? (
        <button 
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-accent-500 hover:text-accent-600 mb-6 group transition-colors"
        >
          <ChevronLeft size={18} className="transition-transform group-hover:-translate-x-0.5" />
          <span className="text-sm font-medium">Back</span>
        </button>
      ) : (
        <SectionHeader section={id} />
      )}
      {children}
    </div>
  );
}

function SectionHeader({ section }: { section: string }) {
  const meta = SETTINGS_SECTIONS.find((s) => s.id === section);
  if (!meta) return null;
  return (
    <header className={cn('flex items-center gap-3 mb-8 pb-5')}>
      <div className="h-10 w-10 rounded-xl bg-accent-50 dark:bg-accent-900/40 text-accent-500 inline-flex items-center justify-center">
        <meta.icon size={20} />
      </div>
      <div>
        <h1 className="text-xl font-semibold text-text-primary">{meta.label}</h1>
        <p className="text-2xs text-text-muted mt-0.5">{meta.description}</p>
      </div>
    </header>
  );
}
