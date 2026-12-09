import { useState } from 'react';
import { api } from '../api/client';

const DEMOS = [
  { id: 'node-info', label: 'Node.js & V8 Internals' },
  { id: 'async-comparison', label: 'Callbacks / Promises / Async' },
  { id: 'streams-buffers', label: 'Streams & Buffers' },
  { id: 'event-emitter', label: 'EventEmitter' }
];

export default function SyllabusModal({ open, onClose }) {
  const [activeEndpoint, setActiveEndpoint] = useState('node-info');
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState('// Select a demo endpoint above and click Run Live Demo.');

  if (!open) return null;

  const runDemo = async (endpoint) => {
    setActiveEndpoint(endpoint);
    setLoading(true);
    try {
      const data = await api.demo.run(endpoint);
      setOutput(`// GET /api/demo/${endpoint} (200 OK)\n\n${JSON.stringify(data, null, 2)}`);
    } catch (err) {
      setOutput(`// Error calling /api/demo/${endpoint}: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="modal d-block"
      tabIndex="-1"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1080 }}
      onClick={onClose}
    >
      <div className="modal-dialog modal-lg modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
        <div className="modal-content border-0 shadow-lg">
          <div className="modal-header">
            <h5 className="modal-title fw-bold">
              <i className="fas fa-graduation-cap text-primary me-2" /> Academic Syllabus &amp; API Hub
            </h5>
            <button type="button" className="btn-close" onClick={onClose} />
          </div>
          <div className="modal-body p-4">
            <div className="d-flex flex-wrap gap-2 mb-3">
              {DEMOS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`btn btn-sm ${activeEndpoint === d.id ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => runDemo(d.id)}
                  disabled={loading}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <pre
              className="p-3 bg-dark text-light rounded-3 small mb-0"
              style={{ maxHeight: 360, overflowY: 'auto' }}
            >
              {loading ? 'Executing live backend demo...' : output}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
