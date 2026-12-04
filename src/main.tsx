import React from 'react';
import ReactDOM from 'react-dom/client';
import { ReactFlowProvider } from '@xyflow/react';
import Editor from '@/components/editor/editor';

import './index.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ReactFlowProvider>
      <div className="relative h-screen w-full overflow-hidden">
        <main className="h-full w-full">
          <Editor />
        </main>
      </div>
    </ReactFlowProvider>
  </React.StrictMode>,
);
