import { LandingView } from "@/components/landing/landing-view";
import { LandingBackdropWrapper } from "@/components/auth/auth-dialog-backdrop";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <LandingBackdropWrapper landing={<LandingView />}>
      {children}
    </LandingBackdropWrapper>
  );
}
