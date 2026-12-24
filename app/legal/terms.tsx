import React from 'react';
import LegalDocument from '../../src/components/LegalDocument';
import doc from '../../legal/terms.json';

export default function TermsScreen() {
  return <LegalDocument doc={doc} />;
}
