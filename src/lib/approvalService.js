import { base44 } from '@/api/base44Client';

export async function submitForApproval({
  projectId,
  projectName,
  towerId,
  towerName,
  requestType,
  requestTypeLabel,
  category,
  summary,
  recordCount,
  payload,
  preview,
}) {
  const user = await base44.auth.me().catch(() => null);
  const approval = await base44.entities.UploadApproval.create({
    project_id: projectId,
    project_name: projectName || '',
    tower_id: towerId || '',
    tower_name: towerName || '',
    request_type: requestType,
    request_type_label: requestTypeLabel,
    category: category,
    summary: summary || '',
    record_count: recordCount || 0,
    payload: payload,
    preview: preview,
    requested_by_name: user?.full_name || user?.email || 'Unknown',
    requested_by_email: user?.email || '',
    requested_by_id: user?.id || '',
    status: 'pending',
  });
  return approval;
}

export async function processApproval(approvalId, action, remarks) {
  const response = await base44.functions.invoke('processUploadApproval', {
    approval_id: approvalId,
    action: action,
    remarks: remarks,
  });
  return response.data;
}