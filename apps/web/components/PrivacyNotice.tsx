'use client';

import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export type PrivacyNoticeData = { content: string; updatedAt: string | null };

export default function PrivacyNotice() {
  const [content, setContent] = useState('');
  useEffect(() => {
    let active = true;
    api<PrivacyNoticeData>('/api/privacy-notice').then(value => { if (active) setContent(value.content); }).catch(() => {});
    return () => { active = false; };
  }, []);
  return content ? <section><h2>Qo‘shimcha ma’lumot</h2><p className="privacy-custom-text">{content}</p></section> : null;
}
