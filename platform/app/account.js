"use client";

import { ClerkProvider, SignInButton, UserButton, useAuth } from "@clerk/react";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";

const inactive = { enabled: false, userId: null, loaded: true };
const Shopper = createContext(inactive);
let tokenForRequest;

export const useShopper = () => useContext(Shopper);

export async function accountFetch(path, options = {}) {
  const token = await tokenForRequest?.();
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", "Bearer " + token);
  return fetch(path, { ...options, headers });
}

function SignedShopper({ children }) {
  const { isLoaded, userId, getToken } = useAuth();
  useLayoutEffect(() => {
    tokenForRequest = getToken;
    return () => {
      tokenForRequest = undefined;
    };
  }, [getToken]);
  return (
    <Shopper.Provider value={{ enabled: true, userId, loaded: isLoaded }}>
      {children}
    </Shopper.Provider>
  );
}

export function Accounts({ children }) {
  const [key, setKey] = useState(null);
  useEffect(() => {
    fetch("/api/v1/capabilities")
      .then((response) => response.json())
      .then((data) => setKey(data.clerkPublishableKey || null))
      .catch(() => {});
  }, []);
  return key ? (
    <ClerkProvider publishableKey={key}>
      <SignedShopper>{children}</SignedShopper>
    </ClerkProvider>
  ) : (
    children
  );
}

export function AccountButton() {
  const shopper = useShopper();
  return (
    <span id="account">
      {shopper.enabled &&
        shopper.loaded &&
        (shopper.userId ? (
          <UserButton />
        ) : (
          <SignInButton mode="modal">
            <button className="secondary-button" type="button">
              Sign in
            </button>
          </SignInButton>
        ))}
    </span>
  );
}
