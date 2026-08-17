/** @jsxImportSource react */
import { useEffect, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";

import { useEspAuth } from "./esp-auth-provider";

export function EspSigninGate({ children }: { children: ReactNode }) {
  const espAuth = useEspAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const onSignin = location.pathname.toLowerCase().startsWith("/signin");

  useEffect(() => {
    if (espAuth.status === "checking") return;
    if (!espAuth.isSignedIn && !onSignin) {
      navigate("/signin", { replace: true });
    } else if (espAuth.isSignedIn && onSignin) {
      navigate("/session", { replace: true });
    }
  }, [espAuth.isSignedIn, espAuth.status, navigate, onSignin]);

  if (espAuth.status === "checking") return null;
  return children;
}
