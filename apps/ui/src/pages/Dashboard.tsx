import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getPowerBIEmbedConfig } from '../services/api';
import { PowerBIEmbed } from 'powerbi-client-react';
import { models } from 'powerbi-client';
import { Sidebar } from '../components/Sidebar';

type ViewType = 'sdk' | 'iframe';

interface EmbedConfig {
  reportId: string;
  embedUrl: string;
  embedToken: string;
}

/* ─── Loading skeleton ─────────────────────────────────── */
const LoadingState = () => (
  <div style={{
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    color: '#4b5563',
  }}>
    <div style={{
      width: 48,
      height: 48,
      borderRadius: '50%',
      border: '3px solid rgba(99,102,241,0.2)',
      borderTopColor: '#6366f1',
      animation: 'spin 0.8s linear infinite',
    }} />
    <p style={{ fontSize: 14, fontWeight: 500 }}>Loading Power BI report…</p>
    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
  </div>
);

/* ─── Error state ──────────────────────────────────────── */
const ErrorState = ({ message }: { message: string }) => (
  <div style={{
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: '2rem',
  }}>
    <div style={{
      width: 52,
      height: 52,
      borderRadius: '50%',
      background: 'rgba(248,113,113,0.1)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2">
        <circle cx="12" cy="12" r="10"/>
        <line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
      </svg>
    </div>
    <div style={{ textAlign: 'center' }}>
      <p style={{ color: '#f87171', fontWeight: 600, marginBottom: 4 }}>Failed to load report</p>
      <p style={{ color: '#6b7280', fontSize: 13, maxWidth: 380 }}>{message}</p>
    </div>
  </div>
);

/* ─── View label pill ──────────────────────────────────── */
const ViewBadge = ({ label, color }: { label: string; color: string }) => (
  <span style={{
    padding: '3px 10px',
    borderRadius: 20,
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: '0.3px',
    background: `${color}18`,
    color,
    border: `1px solid ${color}30`,
  }}>
    {label}
  </span>
);

/* ─── Main Dashboard ───────────────────────────────────── */
export const Dashboard: React.FC = () => {
  const [embedConfig, setEmbedConfig] = useState<EmbedConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ViewType>('sdk');
  const navigate = useNavigate();

  useEffect(() => {
    const fetchConfig = async () => {
      const token = localStorage.getItem('auth_token');
      if (!token) { navigate('/'); return; }
      try {
        const config = await getPowerBIEmbedConfig(token);
        setEmbedConfig(config);
      } catch (err) {
        console.error('Failed to fetch embed config', err);
        setError('Failed to fetch Power BI configuration. Please check the backend and your Azure permissions.');
      }
    };
    fetchConfig();
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem('auth_token');
    navigate('/');
  };

  const viewMeta = activeView === 'sdk'
    ? { label: 'Power BI SDK', color: '#6366f1', desc: 'Rendered via powerbi-client-react' }
    : { label: 'iFrame Embed', color: '#10b981', desc: 'Rendered via native <iframe>' };

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg)' }}>

      {/* Sidebar */}
      <Sidebar activeView={activeView} onViewChange={setActiveView} onLogout={handleLogout} />

      {/* Main area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* Top bar */}
        <header style={{
          height: 56,
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          padding: '0 24px',
          gap: 12,
          background: 'var(--surface)',
          flexShrink: 0,
        }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ color: 'var(--text-h)', fontSize: 15, fontWeight: 600, margin: 0, letterSpacing: '-0.2px' }}>
                {viewMeta.label}
              </h1>
              <ViewBadge label={activeView === 'sdk' ? 'SDK' : 'iFrame'} color={viewMeta.color} />
            </div>
            <p style={{ color: '#4b5563', fontSize: 12, marginTop: 1 }}>{viewMeta.desc}</p>
          </div>

          {/* Status dot */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#4b5563' }}>
            <span style={{
              width: 7, height: 7, borderRadius: '50%',
              background: embedConfig ? '#4ade80' : error ? '#f87171' : '#f59e0b',
              boxShadow: embedConfig ? '0 0 6px #4ade8060' : error ? '0 0 6px #f8717160' : '0 0 6px #f59e0b60',
            }} />
            {embedConfig ? 'Connected' : error ? 'Error' : 'Connecting…'}
          </div>
        </header>

        {/* Report area */}
        <main style={{
          flex: 1,
          overflow: 'hidden',
          background: 'var(--bg)',
          position: 'relative',
        }}>
          {error ? (
            <ErrorState message={error} />
          ) : !embedConfig ? (
            <LoadingState />
          ) : activeView === 'sdk' ? (
            /* ── SDK View ── */
            <div style={{ height: '100%', width: '100%' }}>
              <PowerBIEmbed
                embedConfig={{
                  type: 'report',
                  id: embedConfig.reportId,
                  embedUrl: embedConfig.embedUrl,
                  accessToken: embedConfig.embedToken,
                  tokenType: models.TokenType.Embed,
                  settings: {
                    panes: {
                      filters: { expanded: false, visible: true },
                    },
                    background: models.BackgroundType.Transparent,
                  },
                }}
                cssClassName="pbi-embed-container"
                getEmbeddedComponent={(embeddedReport) => {
                  console.log('[SDK] Report Embedded:', embeddedReport);
                }}
              />
            </div>
          ) : (
            /* ── iFrame View ── */
            <iframe
              title="Power BI Report (iFrame)"
              src={`${embedConfig.embedUrl}&autoAuth=false&ctid=&filterPaneEnabled=false`}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                display: 'block',
              }}
              allowFullScreen
            />
          )}
        </main>
      </div>

      <style>{`
        .pbi-embed-container {
          height: 100%;
          width: 100%;
          border: none;
          display: block;
        }
        .pbi-embed-container iframe {
          border: none !important;
          height: 100% !important;
          width: 100% !important;
        }
      `}</style>
    </div>
  );
};
