# Power BI × React — Industrial-Standard Integration Plan

## 1. Executive Summary

This document is the **complete integration blueprint** for embedding Power BI dashboards inside a React application with **full programmatic control** — not just rendering an iframe, but actually driving filters, slicers, bookmarks, page navigation, exporting, theming, and write-back from your React code.

---

## 2. Integration Approaches — All Possibilities

There are **3 fundamentally different ways** to bring Power BI content into React. Each has trade-offs:

### Approach A — `powerbi-client-react` SDK (⭐ Recommended)

| Aspect | Detail |
|---|---|
| **What** | Official Microsoft React wrapper around the `powerbi-client` JS SDK |
| **Packages** | `powerbi-client-react` + `powerbi-client` |
| **Embed Types** | Report, Dashboard, Tile, Visual, Q&A, Paginated Report |
| **Control Level** | 🔥 **Full** — Filters, Slicers, Bookmarks, Pages, Events, Theme, Export |
| **Authentication** | Embed Token (App Owns Data) or Azure AD Token (User Owns Data) |
| **Best For** | Production SaaS apps, internal portals, ISV products |

```
npm install powerbi-client-react powerbi-client
```

### Approach B — Plain iframe with `Publish to Web`

| Aspect | Detail |
|---|---|
| **What** | Power BI "Publish to Web" generates a public iframe URL |
| **Control Level** | ❌ **None** — read-only, no API, no auth |
| **Security** | ⚠️ **Public** — anyone with the link can view |
| **Best For** | Quick prototypes, public-facing dashboards with no sensitive data |

```html
<iframe src="https://app.powerbi.com/view?r=<token>" />
```

### Approach C — Power BI REST API + Custom Rendering

| Aspect | Detail |
|---|---|
| **What** | Use Power BI REST API to extract raw data, render with your own charts (D3, Recharts, etc.) |
| **Control Level** | 🔥 **Total** — you own the rendering |
| **Complexity** | 🔴 **Very High** — you rebuild all visualization logic |
| **Best For** | When you need Power BI as a *data engine* only, not for its visuals |

> [!IMPORTANT]
> **Recommendation**: Use **Approach A** (`powerbi-client-react` SDK) for industrial-standard integration. It gives you maximum control while preserving Power BI's native visuals, interactivity, and performance.

---

## 3. Authentication & Embedding Models — Deep Dive

### 3.1 App Owns Data (Embed for Customers) — ⭐ Recommended

```mermaid
sequenceDiagram
    participant User as React App User
    participant React as React Frontend
    participant Backend as Node.js Backend
    participant Entra as Microsoft Entra ID
    participant PBI as Power BI REST API

    User->>React: Opens dashboard page
    React->>Backend: GET /api/embed-token
    Backend->>Entra: Client Credentials (Service Principal)
    Entra-->>Backend: Access Token
    Backend->>PBI: POST /GenerateToken (with RLS identity)
    PBI-->>Backend: Embed Token + Embed URL
    Backend-->>React: { embedToken, embedUrl, reportId }
    React->>React: <PowerBIEmbed config={...} />
    React-->>User: Rendered Dashboard with controls
```

**When to use**: External customers, SaaS products, any scenario where end-users do NOT have Power BI licenses.

**Requirements**:
- Azure App Registration (Service Principal)
- Power BI Embedded capacity (F-SKU or A-SKU)
- Backend server to generate tokens securely

### 3.2 User Owns Data (Embed for Organization)

```mermaid
sequenceDiagram
    participant User as Employee
    participant React as React Frontend
    participant Entra as Microsoft Entra ID
    participant PBI as Power BI Service

    User->>React: Opens dashboard page
    React->>Entra: MSAL login (OAuth2 PKCE)
    Entra-->>React: Azure AD Token
    React->>React: <PowerBIEmbed token={aadToken} tokenType="Aad" />
    React-->>User: Rendered Dashboard
```

**When to use**: Internal employees who already have Power BI Pro/PPU licenses.

**Requirements**:
- Users must have Power BI Pro or PPU license
- MSAL.js for frontend auth (`@azure/msal-browser`)
- No dedicated capacity needed (if all users are Pro)

### 3.3 Comparison Table

| Feature | App Owns Data | User Owns Data |
|---|---|---|
| Target Users | External customers | Internal employees |
| User Licensing | ❌ Not required | ✅ Pro/PPU required |
| Auth Method | Service Principal (backend) | User's own Microsoft login |
| Capacity Required | ✅ Yes (F-SKU / A-SKU) | ❌ Optional |
| RLS Support | ✅ Dynamic via embed token | ✅ Via user identity |
| Complexity | Medium (backend needed) | Low (frontend-only possible) |
| Cost Model | Capacity-based | Per-user license |

---

## 4. Full Architecture — Production Grade

```mermaid
graph TB
    subgraph "React Frontend"
        A[React App] --> B[PowerBIEmbed Component]
        A --> C[Custom Filter UI]
        A --> D[Custom Slicer Panel]
        A --> E[Bookmark Manager]
        A --> F[Export Controls]
        A --> G[Page Navigator]
        B --> H[powerbi-client Report Instance]
    end

    subgraph "Node.js Backend"
        I[Express/Fastify API] --> J[Token Service]
        J --> K[MSAL Authentication]
        J --> L[Token Cache]
        I --> M[RLS Identity Resolver]
        I --> N[Export Service]
        I --> O[Dataset Refresh Trigger]
    end

    subgraph "Azure / Microsoft"
        P[Microsoft Entra ID]
        Q[Power BI REST API]
        R[Power BI Service / Workspace]
        S[Fabric Capacity F-SKU]
    end

    subgraph "Data Layer"
        T[SQL Database / Dataverse]
        U[Data Gateway]
    end

    C --> H
    D --> H
    E --> H
    F --> H
    G --> H

    K --> P
    J --> Q
    N --> Q
    O --> Q
    R --> S
    T --> U --> R

    style A fill:#1a1a2e,stroke:#16213e,color:#e94560
    style I fill:#0f3460,stroke:#16213e,color:#e94560
```

---

## 5. Programmatic Control — Everything You Can Do

This is the key differentiator from just rendering an iframe. With the JS SDK you get a `report` instance that gives you **full control**.

### 5.1 Getting the Report Instance

```tsx
import { PowerBIEmbed } from 'powerbi-client-react';
import { models, Report } from 'powerbi-client';

const [report, setReport] = useState<Report | null>(null);

<PowerBIEmbed
  embedConfig={embedConfig}
  getEmbeddedComponent={(embeddedReport) => {
    setReport(embeddedReport as Report);
  }}
/>
```

### 5.2 Filters — Programmatic Control

```tsx
// Apply a Basic Filter
const filter: models.IBasicFilter = {
  $schema: "http://powerbi.com/product/schema#basic",
  target: { table: "Sales", column: "Region" },
  operator: "In",
  values: ["North", "South"],
  filterType: models.FilterType.BasicFilter,
};
await report.setFilters([filter]);

// Apply an Advanced Filter
const advFilter: models.IAdvancedFilter = {
  $schema: "http://powerbi.com/product/schema#advanced",
  target: { table: "Sales", column: "Amount" },
  logicalOperator: "And",
  conditions: [
    { operator: "GreaterThan", value: 1000 },
    { operator: "LessThan", value: 50000 },
  ],
  filterType: models.FilterType.AdvancedFilter,
};
await report.setFilters([advFilter]);

// Get current filters
const currentFilters = await report.getFilters();

// Remove all filters
await report.removeFilters();

// Page-level filter
const page = await report.getActivePage();
await page.setFilters([filter]);

// Visual-level filter
const visuals = await page.getVisuals();
const targetVisual = visuals.find(v => v.title === "Sales Chart");
await targetVisual.setFilters([filter]);
```

### 5.3 Slicers — Programmatic Control

```tsx
// Get all slicers
const page = await report.getActivePage();
const visuals = await page.getVisuals();
const slicers = visuals.filter(v => v.type === 'slicer');

// Set slicer state
const dateSlicer = slicers.find(s => s.title === 'Date Range');
await dateSlicer.setSlicerState({
  filters: [{
    $schema: "http://powerbi.com/product/schema#basic",
    target: { table: "Calendar", column: "Date" },
    operator: "In",
    values: ["2025-01-01", "2025-12-31"],
    filterType: models.FilterType.BasicFilter,
  }]
});

// Get slicer state
const slicerState = await dateSlicer.getSlicerState();

// Reset slicer
await dateSlicer.setSlicerState({ filters: [] });
```

### 5.4 Bookmarks — Save & Restore Views

```tsx
// Get all report bookmarks
const bookmarks = await report.bookmarksManager.getBookmarks();

// Apply a bookmark
await report.bookmarksManager.apply("BookmarkName");

// Capture current state (save to your DB)
const captured = await report.bookmarksManager.capture();
const stateToSave = captured.state; // base64 string

// Restore a previously captured state
await report.bookmarksManager.applyState(savedState);
```

### 5.5 Page Navigation

```tsx
// Get all pages
const pages = await report.getPages();

// Navigate to a specific page
await report.setPage("ReportSection2");

// Get active page
const activePage = await report.getActivePage();
console.log(activePage.displayName);
```

### 5.6 Events — React to User Interactions

```tsx
<PowerBIEmbed
  embedConfig={embedConfig}
  eventHandlers={
    new Map([
      ['loaded', () => console.log('Report loaded')],
      ['rendered', () => console.log('Report rendered')],
      ['error', (event) => console.error(event.detail)],
      ['dataSelected', (event) => {
        // User clicked on a data point
        const { dataPoints } = event.detail;
        handleDataPointClick(dataPoints);
      }],
      ['buttonClicked', (event) => {
        const { id, title } = event.detail;
        handleButtonAction(id, title);
      }],
      ['filtersApplied', (event) => {
        syncFiltersToReactState(event.detail);
      }],
      ['pageChanged', (event) => {
        updateBreadcrumb(event.detail.newPage);
      }],
    ])
  }
/>
```

### 5.7 Visual Embedding — Single Chart

```tsx
const visualConfig = {
  type: 'visual',
  id: reportId,
  embedUrl: embedUrl,
  accessToken: token,
  tokenType: models.TokenType.Embed,
  pageName: "ReportSection1",
  visualName: "VisualContainer1",
};

// Embed a single visual, not the whole report
<PowerBIEmbed embedConfig={visualConfig} />
```

### 5.8 Export — PDF, PPT, Image

```tsx
// Export the full report
const exportResult = await report.print(); // Opens browser print dialog

// Programmatic export via REST API (backend)
// POST /v1.0/myorg/groups/{groupId}/reports/{reportId}/ExportTo
// Supports: PDF, PPTX, PNG, XLSX
```

### 5.9 Theming

```tsx
// Apply a custom theme
const customTheme = {
  name: "MyAppTheme",
  dataColors: ["#e94560", "#0f3460", "#16213e", "#1a1a2e", "#533483"],
  background: "#1a1a2e",
  foreground: "#e94560",
};
await report.applyTheme({ themeJson: customTheme });

// Reset to default theme
await report.resetTheme();
```

### 5.10 Full Screen & Layout Modes

```tsx
// Enter full screen
await report.fullscreen();

// Exit full screen
await report.exitFullscreen();

// Set mobile layout
const settings = {
  layoutType: models.LayoutType.MobilePortrait,
};
await report.updateSettings(settings);
```

### Summary — All Available Controls

| Capability | API | Level |
|---|---|---|
| Apply/Remove Filters | `setFilters()` / `removeFilters()` | Report, Page, Visual |
| Control Slicers | `setSlicerState()` / `getSlicerState()` | Visual |
| Navigate Pages | `setPage()` / `getPages()` | Report |
| Bookmarks | `apply()` / `capture()` / `applyState()` | Report |
| Event Handlers | `dataSelected`, `filtersApplied`, etc. | Report |
| Theming | `applyTheme()` / `resetTheme()` | Report |
| Export/Print | `print()` / REST API export | Report |
| Full Screen | `fullscreen()` / `exitFullscreen()` | Report |
| Refresh Data | `refresh()` | Report |
| Layout Mode | `updateSettings()` | Report |
| Single Visual | Embed specific visual by name | Visual |
| Q&A Natural Language | Embed Q&A component | Report |
| Hide/Show Panes | `settings.panes` in embed config | Report |

---

## 6. Security — Row-Level Security (RLS)

### 6.1 How Dynamic RLS Works

```mermaid
graph LR
    A[User logs into your app] --> B[Backend identifies user's tenant/role]
    B --> C[Backend calls GenerateToken API with identities]
    C --> D[Embed Token enforces DAX filter]
    D --> E[User sees only their data]
    
    style A fill:#16213e,color:#fff
    style E fill:#e94560,color:#fff
```

### 6.2 Backend Implementation

```typescript
// In your Node.js backend
async function generateEmbedToken(userId: string, tenantId: string) {
  const accessToken = await getServicePrincipalToken();
  
  const response = await axios.post(
    `https://api.powerbi.com/v1.0/myorg/groups/${groupId}/reports/${reportId}/GenerateToken`,
    {
      accessLevel: "View",
      identities: [{
        username: tenantId,          // Maps to USERPRINCIPALNAME() in DAX
        roles: ["TenantDataRole"],   // RLS role name in Power BI Desktop
        datasets: [datasetId]
      }]
    },
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  return {
    embedToken: response.data.token,
    embedUrl: `https://app.powerbi.com/reportEmbed?reportId=${reportId}&groupId=${groupId}`,
    reportId
  };
}
```

### 6.3 DAX Rule in Power BI Desktop

```dax
// Table: Sales, Filter expression:
[TenantID] = USERPRINCIPALNAME()
```

---

## 7. Backend Architecture — Node.js / Express

### 7.1 Required Dependencies

```json
{
  "dependencies": {
    "@azure/msal-node": "^2.x",
    "express": "^4.x",
    "axios": "^1.x",
    "node-cache": "^5.x",
    "dotenv": "^16.x"
  }
}
```

### 7.2 Token Service with Caching

```typescript
// services/powerbi-token.service.ts
import { ConfidentialClientApplication } from '@azure/msal-node';
import NodeCache from 'node-cache';

const tokenCache = new NodeCache({ stdTTL: 3000 }); // 50 min cache (token lasts 60 min)

const msalConfig = {
  auth: {
    clientId: process.env.AZURE_CLIENT_ID!,
    authority: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}`,
    clientSecret: process.env.AZURE_CLIENT_SECRET!,
  }
};

const cca = new ConfidentialClientApplication(msalConfig);

export async function getAccessToken(): Promise<string> {
  const cached = tokenCache.get<string>('pbi_access_token');
  if (cached) return cached;

  const result = await cca.acquireTokenByClientCredential({
    scopes: ['https://analysis.windows.net/powerbi/api/.default']
  });

  tokenCache.set('pbi_access_token', result!.accessToken);
  return result!.accessToken;
}
```

### 7.3 API Routes

```typescript
// routes/powerbi.routes.ts
router.get('/api/embed-config/:reportId', async (req, res) => {
  const { reportId } = req.params;
  const user = req.user; // from your auth middleware

  const embedConfig = await generateEmbedToken(
    user.id,
    user.tenantId
  );

  res.json(embedConfig);
});

router.post('/api/export-report', async (req, res) => {
  const { reportId, format } = req.body; // format: PDF, PPTX, XLSX
  const exportResult = await triggerExport(reportId, format);
  res.json(exportResult);
});

router.post('/api/refresh-dataset', async (req, res) => {
  const { datasetId } = req.body;
  await triggerDatasetRefresh(datasetId);
  res.json({ status: 'refresh_triggered' });
});
```

---

## 8. React Component Architecture

### 8.1 Component Tree

```
src/
├── components/
│   └── PowerBI/
│       ├── PowerBIDashboard.tsx      ← Main container component
│       ├── PowerBIReport.tsx          ← Wrapper around PowerBIEmbed
│       ├── FilterPanel.tsx            ← Custom filter UI
│       ├── SlicerPanel.tsx            ← Custom slicer controls
│       ├── BookmarkManager.tsx        ← Save/restore views
│       ├── PageNavigator.tsx          ← Tab-based page navigation
│       ├── ExportMenu.tsx             ← PDF/PPT/Excel export
│       ├── ThemeSwitcher.tsx          ← Light/Dark/Custom theme
│       └── hooks/
│           ├── usePowerBIEmbed.ts     ← Token fetch + embed config
│           ├── usePowerBIFilters.ts   ← Filter state management
│           ├── usePowerBIEvents.ts    ← Event handler registration
│           └── useTokenRefresh.ts     ← Proactive token refresh
├── services/
│   └── powerbi.service.ts            ← API calls to your backend
├── store/
│   └── powerbiSlice.ts               ← Redux/Zustand state for PBI
└── types/
    └── powerbi.types.ts              ← TypeScript interfaces
```

### 8.2 Main Dashboard Component

```tsx
// components/PowerBI/PowerBIDashboard.tsx
const PowerBIDashboard: React.FC = () => {
  const { embedConfig, isLoading } = usePowerBIEmbed('report-id-here');
  const { report, setReport } = usePowerBIReport();
  const { applyFilter, clearFilters } = usePowerBIFilters(report);

  if (isLoading) return <DashboardSkeleton />;

  return (
    <div className="pbi-dashboard-container">
      <header className="pbi-controls-bar">
        <FilterPanel onApply={applyFilter} onClear={clearFilters} />
        <SlicerPanel report={report} />
        <BookmarkManager report={report} />
        <ExportMenu report={report} />
        <ThemeSwitcher report={report} />
      </header>

      <PageNavigator report={report} />

      <div className="pbi-report-container">
        <PowerBIEmbed
          embedConfig={embedConfig}
          cssClassName="pbi-report-frame"
          getEmbeddedComponent={(r) => setReport(r as Report)}
          eventHandlers={new Map([
            ['loaded', () => console.log('✅ Report loaded')],
            ['error', (e) => console.error('❌ PBI Error:', e.detail)],
            ['dataSelected', handleDataSelection],
          ])}
        />
      </div>
    </div>
  );
};
```

### 8.3 Token Refresh Hook

```tsx
// hooks/useTokenRefresh.ts
export function useTokenRefresh(report: Report | null, refreshIntervalMs = 50 * 60 * 1000) {
  useEffect(() => {
    if (!report) return;

    const interval = setInterval(async () => {
      try {
        const { accessToken } = await powerbiService.getEmbedConfig('report-id');
        await report.setAccessToken(accessToken);
        console.log('🔄 Token refreshed silently');
      } catch (err) {
        console.error('Token refresh failed:', err);
      }
    }, refreshIntervalMs);

    return () => clearInterval(interval);
  }, [report, refreshIntervalMs]);
}
```

---

## 9. Performance Optimization

### 9.1 Phased Loading Strategy

```mermaid
graph LR
    A["1. preload()"] --> B["2. bootstrap()"] --> C["3. load()"]
    
    A -- "Download JS/CSS assets" --> A
    B -- "Create iframe before token is ready" --> B
    C -- "Render report with token" --> C
```

```tsx
import { service as pbiService } from 'powerbi-client';

// Step 1: Preload assets on app initialization
pbiService.preload({ type: 'report' });

// Step 2: Bootstrap container before token arrives
const container = document.getElementById('pbi-container');
pbiService.bootstrap(container, { type: 'report' });

// Step 3: Load with actual config when token is ready
pbiService.load(container, embedConfig);
```

### 9.2 Best Practices Checklist

| Practice | Impact | How |
|---|---|---|
| Use `preload()` on app init | ⬇️ 30-40% load time reduction | Call once when app mounts |
| Use `bootstrap()` before token | ⬇️ Parallel iframe + token fetch | Start iframe while backend generates token |
| Token caching (backend) | ⬇️ API call reduction | Cache with 50min TTL |
| Proactive token refresh | ✅ Zero-downtime viewing | Refresh at 50min (token expires at 60min) |
| `visibility: hidden` not `display: none` | ✅ Correct rendering | CSS rule for hidden containers |
| Limit visuals per page | ⬇️ Query count reduction | Max 8-10 visuals per page |
| Star schema data model | ⬇️ Query time | Optimize in Power BI Desktop |
| Composite models | ⬇️ Import + DirectQuery hybrid | Aggregations in Import, detail in DQ |

---

## 10. Write-Back & Real-Time Data

### 10.1 Write-Back Pattern (React → Database → Power BI)

Power BI does **not** support direct write-back. Here's the industrial pattern:

```mermaid
graph LR
    A[React Form] --> B[Your Backend API]
    B --> C[SQL Database / Dataverse]
    C --> D[Power BI DirectQuery]
    D --> E[Report auto-refreshes]
    
    style A fill:#e94560,color:#fff
    style E fill:#0f3460,color:#fff
```

**Options for write-back**:
1. **Custom React form alongside embedded report** — your form writes to DB, Power BI in DirectQuery mode picks it up
2. **Power Apps visual inside Power BI** — embedded Power App with `Patch()` function
3. **Third-party visuals** — Inforiver, Acterys (from AppSource)

### 10.2 Real-Time Streaming

> [!WARNING]
> Microsoft is **deprecating** Push/Streaming datasets creation after **October 31, 2027**. Plan for migration to **Microsoft Fabric Real-Time Intelligence**.

**Current options**:
- **Push Dataset API** — POST JSON data to Power BI REST API
- **DirectQuery** — Live connection to database (shows latest data on each interaction)
- **Automatic Page Refresh** — Configure in Power BI Desktop (minimum 30 seconds for DQ)
- **Fabric Real-Time Intelligence** — Future-proof streaming solution (Eventstreams, KQL)

---

## 11. Licensing & Pricing

### 11.1 SKU Comparison

| SKU | Type | Cost Basis | Min for No-User-License | Best For |
|---|---|---|---|---|
| **F-SKU** (Fabric) | ⭐ Current standard | Pay-as-you-go or Reserved | F64 (~$5K/mo) | New projects, full Fabric ecosystem |
| **A-SKU** (Embedded) | Legacy/dedicated | Azure node billing | A1 (~$735/mo) | Pure embedding, ISV apps |
| **PPU** | Per-user premium | $20/user/month | N/A (all users need PPU) | Small internal teams |
| **Pro** | Per-user standard | $10/user/month | N/A | Individual/collaboration |

### 11.2 Cost Optimization

- **Pause/Resume**: F-SKUs support pausing capacity when not in use (dev/staging)
- **Right-size**: Start with smallest SKU, monitor utilization, scale up
- **MACC**: Apply Azure consumption commitment to Fabric spend
- **Break-even analysis**: For >50 internal users, F64 may be cheaper than Pro licenses

---

## 12. Azure App Registration Requirements

### Step-by-step setup:

1. **Register App** in Microsoft Entra ID (Azure Portal → App registrations)
2. **API Permissions** — Add these delegated/application permissions:
   - `Report.Read.All`
   - `Report.ReadWrite.All` (if editing)
   - `Dataset.Read.All`
   - `Workspace.Read.All`
   - `Content.Create` (if creating reports)
   - `Tenant.Read.All` (admin)
3. **Client Secret** — Generate and store securely
4. **Service Principal** — Add to Power BI workspace as Admin/Member
5. **Enable Service Principal access** — Power BI Admin Portal → Tenant Settings → "Allow service principals to use Power BI APIs"

### Environment Variables

```env
# .env (never commit this!)
AZURE_TENANT_ID=your-tenant-id
AZURE_CLIENT_ID=your-client-id
AZURE_CLIENT_SECRET=your-client-secret
PBI_WORKSPACE_ID=your-workspace-id
PBI_REPORT_ID=your-report-id
PBI_DATASET_ID=your-dataset-id
```

---

## 13. CI/CD & DevOps

### 13.1 Power BI Report Deployment Pipeline

```mermaid
graph LR
    A[Power BI Desktop .pbix] --> B[Git Repository]
    B --> C[Azure DevOps / GitHub Actions]
    C --> D[Power BI REST API: Import]
    D --> E[Dev Workspace]
    E --> F[Test Workspace]
    F --> G[Prod Workspace]
    
    style G fill:#0f3460,color:#fff
```

### 13.2 PBIR Format (New Standard)

As of 2026, Microsoft recommends the **PBIR (Power BI Report)** format:
- JSON-based, Git-friendly (diff-able)
- Separates report layout from data model
- Works with Power BI Desktop Developer Mode

### 13.3 React App CI/CD

```yaml
# .github/workflows/deploy.yml
name: Deploy React + PBI App
on:
  push:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm run build
      - run: npm test
      # Deploy to Azure Static Web Apps / Vercel / etc.
```

---

## 14. Error Handling & Monitoring

### 14.1 Error Handler Component

```tsx
const errorHandlers = new Map([
  ['error', (event: CustomEvent) => {
    const error = event.detail;
    switch (error.message) {
      case 'TokenExpired':
        refreshTokenAndReload();
        break;
      case 'LoadReportFailed':
        showErrorBoundary('Report could not be loaded');
        break;
      case 'GetReportsFailed':
        showErrorBoundary('Permission denied');
        break;
      default:
        logToMonitoring(error);
    }
  }],
]);
```

### 14.2 Monitoring Setup

| Tool | Purpose |
|---|---|
| Application Insights | Backend API performance, token generation latency |
| Power BI Usage Metrics | Report views, user engagement, slow queries |
| Performance Analyzer | DAX query optimization in Power BI Desktop |
| React Error Boundary | Frontend crash recovery |

---

## 15. Phased Implementation Roadmap

### Phase 1: Foundation (Week 1-2)
- [ ] Azure App Registration + Service Principal setup
- [ ] Power BI Embedded capacity provisioning (F-SKU)
- [ ] Backend token service (Node.js + MSAL)
- [ ] Basic `PowerBIEmbed` component rendering a report
- [ ] Token refresh mechanism

### Phase 2: Control Layer (Week 3-4)
- [ ] Custom filter panel (React ↔ Power BI filters)
- [ ] Slicer programmatic control
- [ ] Page navigation tabs
- [ ] Event handlers (dataSelected, pageChanged)
- [ ] Bookmark save/restore

### Phase 3: Security & Multi-tenancy (Week 5-6)
- [ ] RLS roles defined in Power BI Desktop
- [ ] Dynamic identity injection in embed token
- [ ] Multi-tenant data isolation testing
- [ ] Permission-based report access control

### Phase 4: Advanced Features (Week 7-8)
- [ ] Export (PDF, PPT, Excel) via REST API
- [ ] Custom theming (match your app's design system)
- [ ] Q&A natural language embedding
- [ ] Single visual embedding
- [ ] Write-back form integration

### Phase 5: Production Hardening (Week 9-10)
- [ ] Performance optimization (preload, bootstrap, caching)
- [ ] Error boundary & retry logic
- [ ] Monitoring & alerting setup
- [ ] CI/CD pipeline for reports + React app
- [ ] Load testing & capacity right-sizing

---

## User Review Required

> [!IMPORTANT]
> **Decision 1**: Which embedding model do you need?
> - **App Owns Data** — Your app users don't have Power BI licenses (SaaS/external)
> - **User Owns Data** — Your users are internal employees with Power BI Pro/PPU

> [!IMPORTANT]
> **Decision 2**: What level of control do you need from Day 1?
> - Just rendering + basic filters?
> - Full control (filters + slicers + bookmarks + export)?
> - Write-back capability?

> [!WARNING]
> **Decision 3**: Do you already have an Azure subscription with Power BI capacity, or does this need to be provisioned?

## Open Questions

> [!IMPORTANT]
> 1. Your LTAC project — is this the React project you want to embed Power BI into, or is this a separate new project?
> 2. Do you need multi-tenant RLS (different users seeing different data)?
> 3. What's your current backend stack — Node.js, .NET, Python, or something else?
> 4. Do you already have Power BI reports published to a workspace, or are those yet to be created?
> 5. Is this for external customers (SaaS) or internal team dashboards?

---

## Verification Plan

### Automated Tests
- Unit tests for token service (mock MSAL)
- Integration tests for embed config API endpoints
- E2E tests with Playwright (verify report loads, filters apply)

### Manual Verification
- Verify RLS: Login as different tenants, confirm data isolation
- Token expiry: Let token expire, verify silent refresh works
- Performance: Measure time-to-interactive with Chrome DevTools
- Export: Trigger PDF/PPT export and verify output
- Mobile: Test responsive layout on tablet/phone viewports
