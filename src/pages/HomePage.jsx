import React, { Suspense, lazy } from 'react';
import PageShell from '../components/PageShell';
import HeroSection from '../components/HeroSection';
import UploadSection from '../components/UploadSection';
import TrustedBrands from '../components/TrustedBrands';

// Lazy-load below-the-fold sections so critical hero & upload box render immediately
const HowItWorksSection = lazy(() => import('../components/HowItWorksSection'));
const FaqSection = lazy(() => import('../components/FaqSection'));
const LandingFooterSection = lazy(() => import('../components/LandingFooterSection'));

export default function HomePage() {
  return (
    <PageShell showFloatingIcons>
      <HeroSection />
      <UploadSection />
      <TrustedBrands />
      <Suspense fallback={<div className="h-[360px]" aria-hidden="true" />}>
        <HowItWorksSection />
        <FaqSection />
        <LandingFooterSection />
      </Suspense>
    </PageShell>
  );
}
