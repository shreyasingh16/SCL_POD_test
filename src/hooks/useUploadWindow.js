import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';

/**
 * Checks whether uploads are currently allowed for a given project + category + sub_item.
 * - If no config exists or from_day/to_day are not set → allowed (no restriction).
 * - If configured → allowed only when today's day-of-month falls within [from_day, to_day].
 */
export function useUploadWindow(projectId, category, subItem) {
  const [allowed, setAllowed] = useState(true);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      if (!projectId || !category || !subItem) {
        setAllowed(true);
        setLoading(false);
        return;
      }
      try {
        const configs = await base44.entities.UploadWindowConfig.filter({
          project_id: projectId,
          category,
          sub_item: subItem,
        });
        if (cancelled) return;
        const cfg = configs[0];
        setConfig(cfg);
        if (!cfg || cfg.from_day == null || cfg.to_day == null) {
          setAllowed(true);
        } else {
          const today = new Date().getDate();
          setAllowed(today >= cfg.from_day && today <= cfg.to_day);
        }
      } catch {
        if (!cancelled) setAllowed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    check();
    return () => { cancelled = true; };
  }, [projectId, category, subItem]);

  return { allowed, config, loading };
}