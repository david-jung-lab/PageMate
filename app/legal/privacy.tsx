import React from 'react';
import LegalDocument from '../../src/components/LegalDocument';
import doc from '../../legal/privacy.json';

export default function PrivacyScreen() {
  return <LegalDocument doc={doc} />;
}
