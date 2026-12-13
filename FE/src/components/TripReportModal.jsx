import { useToast } from '../context/ToastContext';

function escapeCsv(val) {
  const s = String(val ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function TripReportModal({
  open,
  onClose,
  result,
  activeRoute,
  routesList,
  selectedRouteIdx,
  includeTolls,
  appliedToll,
  vehicleLabel,
  loadLabel,
  fuelType,
  selectedCityRate,
  durationText
}) {
  const { showToast } = useToast();

  if (!open || !result) return null;

  const activeEconomics = activeRoute?.economics || result;
  const comp = activeEconomics?.comparison || result.comparison;
  const road = activeRoute?.roadSummary || result.roadSummary;
  const distKm = activeRoute ? activeRoute.distanceKm : result.distanceKm;
  const title = `${result.waypoints[0].name} -> ${result.waypoints[result.waypoints.length - 1].name}`;

  const buildShareText = () => {
    const lines = [
      `RouteWise Trip Cost Report: ${title}`,
      `Route ${selectedRouteIdx + 1}: ${activeRoute?.label || 'Primary'} | ${distKm.toFixed(1)} km | ${durationText}`,
      `Road Quality: ${road?.roadQualityScore ?? '-'}/100 (${road?.highwayPercent ?? 0}% Highway, Avg ${road?.averageSpeedKmh ?? '-'} km/h)`,
      road?.corridorNames?.length ? `Corridors: ${road.corridorNames.join(', ')}` : null,
      `Vehicle: ${vehicleLabel} (${loadLabel}) | City Rates: ${selectedCityRate}`,
      `--- Fuel Breakdown${includeTolls && appliedToll > 0 ? ` (Incl. Rs.${appliedToll} FASTag Toll)` : ''} ---`,
      `Petrol: Rs.${(comp.petrol.cost + appliedToll).toFixed(2)} (${comp.petrol.quantityL.toFixed(1)} L, ${comp.petrol.co2Kg} kg CO2)`,
      `Diesel: Rs.${(comp.diesel.cost + appliedToll).toFixed(2)} (${comp.diesel.quantityL.toFixed(1)} L, ${comp.diesel.co2Kg} kg CO2)`,
      `CNG:    Rs.${(comp.cng.cost + appliedToll).toFixed(2)} (${comp.cng.quantityKg.toFixed(1)} kg, ${comp.cng.co2Kg} kg CO2)`,
      `CNG Savings vs Petrol: Rs.${comp.savingsVsPetrol.toFixed(2)} (${comp.savingsPercent}%)`
    ].filter(Boolean);
    return lines.join('\n');
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      showToast('Trip cost summary copied to clipboard!', 'success');
    } catch {
      showToast('Could not access clipboard in this browser.', 'warning');
    }
  };

  const handleDownloadCsv = () => {
    const headers = [
      'Origin',
      'Destination',
      'Waypoints',
      'Route Option',
      'Distance (km)',
      'Duration',
      'Highway (%)',
      'Road Quality (/100)',
      'Vehicle Class',
      'Load Mode',
      'Toll Included (INR)',
      'Petrol Total (INR)',
      'Diesel Total (INR)',
      'CNG Total (INR)',
      'CNG Savings vs Petrol (INR)'
    ];
    const row = [
      result.waypoints[0].name,
      result.waypoints[result.waypoints.length - 1].name,
      result.waypoints.map((w) => w.name).join(' -> '),
      `Route ${selectedRouteIdx + 1}: ${activeRoute?.label || 'Primary'}`,
      distKm.toFixed(1),
      durationText,
      road?.highwayPercent ?? 0,
      road?.roadQualityScore ?? 0,
      vehicleLabel,
      loadLabel,
      appliedToll,
      (comp.petrol.cost + appliedToll).toFixed(2),
      (comp.diesel.cost + appliedToll).toFixed(2),
      (comp.cng.cost + appliedToll).toFixed(2),
      comp.savingsVsPetrol.toFixed(2)
    ];
    const csv = `${headers.map(escapeCsv).join(',')}\n${row.map(escapeCsv).join(',')}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `routewise-trip-${result.waypoints[0].name.toLowerCase()}-${result.waypoints[result.waypoints.length - 1].name.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded CSV trip report!', 'success');
  };

  return (
    <div
      className="modal d-block trip-report-modal-overlay"
      tabIndex="-1"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1090 }}
      onClick={onClose}
    >
      <div className="modal-dialog modal-dialog-centered modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-content trip-report-printable">
          <div className="modal-header no-print">
            <h5 className="modal-title fw-bold">
              <i className="fas fa-file-invoice text-primary me-2" />
              Trip Cost &amp; Route Comparison Report
            </h5>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>

          <div className="modal-body">
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 pb-3 mb-3 border-bottom">
              <div>
                <h5 className="fw-bold mb-1">{title}</h5>
                <div className="small text-muted">
                  Route {selectedRouteIdx + 1}: <strong>{activeRoute?.label || 'Primary Route'}</strong> &bull;{' '}
                  {distKm.toFixed(1)} km &bull; {durationText}
                </div>
                {road?.corridorNames?.length > 0 && (
                  <div className="small text-muted">Corridors: {road.corridorNames.join(', ')}</div>
                )}
              </div>
              <div className="text-end small">
                <div>
                  Vehicle: <strong>{vehicleLabel}</strong> ({loadLabel})
                </div>
                <div className="text-muted">
                  Focus Fuel: <strong className="text-uppercase">{fuelType}</strong> &bull; Rates: {selectedCityRate}
                </div>
              </div>
            </div>

            <div className="row g-2 mb-3 small">
              <div className="col-sm-4">
                <div className="p-2 border rounded bg-light">
                  <div className="text-muted">Highway Share</div>
                  <strong>{road?.highwayPercent ?? 0}% NH/Expressway</strong>
                </div>
              </div>
              <div className="col-sm-4">
                <div className="p-2 border rounded bg-light">
                  <div className="text-muted">Road Quality</div>
                  <strong>{road?.roadQualityScore ?? 0}/100 (Avg {road?.averageSpeedKmh ?? 0} km/h)</strong>
                </div>
              </div>
              <div className="col-sm-4">
                <div className="p-2 border rounded bg-light">
                  <div className="text-muted">FASTag Toll Est.</div>
                  <strong>
                    {activeEconomics?.estimatedTollCost > 0
                      ? `₹${activeEconomics.estimatedTollCost} (${includeTolls ? 'Included' : 'Not Added'})`
                      : 'Toll-Free Est.'}
                  </strong>
                </div>
              </div>
            </div>

            <h6 className="fw-bold small mb-2">Multi-Fuel Cost Comparison</h6>
            <div className="table-responsive mb-3">
              <table className="table table-sm table-bordered align-middle small mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Fuel</th>
                    <th>Fuel Quantity</th>
                    <th>Base Fuel Cost</th>
                    <th>Toll Est.</th>
                    <th>Total Cost</th>
                    <th>Running Cost</th>
                    <th>CO₂</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Petrol</strong></td>
                    <td>{comp.petrol.quantityL.toFixed(1)} L</td>
                    <td>₹{comp.petrol.cost.toFixed(2)}</td>
                    <td>₹{appliedToll}</td>
                    <td><strong>₹{(comp.petrol.cost + appliedToll).toFixed(2)}</strong></td>
                    <td>₹{comp.petrol.costPerKm.toFixed(2)} / km</td>
                    <td>{comp.petrol.co2Kg} kg</td>
                  </tr>
                  <tr>
                    <td><strong>Diesel</strong></td>
                    <td>{comp.diesel.quantityL.toFixed(1)} L</td>
                    <td>₹{comp.diesel.cost.toFixed(2)}</td>
                    <td>₹{appliedToll}</td>
                    <td><strong>₹{(comp.diesel.cost + appliedToll).toFixed(2)}</strong></td>
                    <td>₹{comp.diesel.costPerKm.toFixed(2)} / km</td>
                    <td>{comp.diesel.co2Kg} kg</td>
                  </tr>
                  <tr className="table-success">
                    <td><strong>CNG</strong></td>
                    <td>{comp.cng.quantityKg.toFixed(1)} kg</td>
                    <td>₹{comp.cng.cost.toFixed(2)}</td>
                    <td>₹{appliedToll}</td>
                    <td><strong>₹{(comp.cng.cost + appliedToll).toFixed(2)}</strong></td>
                    <td>₹{comp.cng.costPerKm.toFixed(2)} / km</td>
                    <td>{comp.cng.co2Kg} kg</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {routesList.length > 1 && (
              <div className="mb-2">
                <h6 className="fw-bold small mb-2">All Route Options Compared</h6>
                <div className="table-responsive">
                  <table className="table table-sm table-bordered small mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Route</th>
                        <th>Distance</th>
                        <th>Time</th>
                        <th>Highway %</th>
                        <th>Quality</th>
                        <th>Base Fuel</th>
                        <th>Est. Toll</th>
                      </tr>
                    </thead>
                    <tbody>
                      {routesList.map((r, i) => (
                        <tr key={r.routeId || i} className={i === selectedRouteIdx ? 'table-primary' : ''}>
                          <td>Route {i + 1}: {r.label}</td>
                          <td>{r.distanceKm.toFixed(1)} km</td>
                          <td>{Math.floor(r.durationMinutes / 60)}h {r.durationMinutes % 60}m</td>
                          <td>{r.roadSummary?.highwayPercent ?? 0}%</td>
                          <td>{r.roadSummary?.roadQualityScore ?? 0}/100</td>
                          <td>₹{r.economics?.totalCost?.toFixed(0)}</td>
                          <td>₹{r.economics?.estimatedTollCost ?? 0}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="small text-muted mt-2">
              CNG saves <strong>₹{comp.savingsVsPetrol.toFixed(2)}</strong> ({comp.savingsPercent}%) in fuel vs. Petrol on this {distKm.toFixed(0)} km journey.
            </div>
          </div>

          <div className="modal-footer no-print d-flex justify-content-between flex-wrap gap-2">
            <div className="d-flex gap-2 flex-wrap">
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={handleCopySummary}>
                <i className="fas fa-copy me-1" /> Copy Summary
              </button>
              <button type="button" className="btn btn-sm btn-outline-success" onClick={handleDownloadCsv}>
                <i className="fas fa-file-csv me-1" /> Download CSV
              </button>
            </div>
            <div className="d-flex gap-2">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => window.print()}>
                <i className="fas fa-print me-1" /> Print / Save PDF
              </button>
              <button type="button" className="btn btn-sm btn-secondary" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
