'use client';

import { useEffect } from 'react';

// Forwards at once, keeping the query and anchor of the old link (e.g. ?family=...).
export default function ForwardToTaxonomicDistribution() {
  useEffect(() => {
    window.location.replace(`/taxonomic-distribution${window.location.search}${window.location.hash}`);
  }, []);
  return null;
}
