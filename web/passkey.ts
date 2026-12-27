import "webauthn-polyfills";

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Registers the owner's passkey. Only ES256, the one key type the Agent API takes. */
export async function createPasskey(rpId: string): Promise<{ id: string; publicKey: string }> {
  const random = (): string => base64url(crypto.getRandomValues(new Uint8Array(32)));
  const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON({
    rp: { name: "Nofunder", id: rpId },
    user: { id: random(), name: "nofunder-owner", displayName: "Nofunder owner" },
    // Registration is not verified: the agent is bound to the public key, and the next signature proves it.
    challenge: random(),
    pubKeyCredParams: [{ type: "public-key", alg: -7 }],
    authenticatorSelection: { userVerification: "required", residentKey: "required", requireResidentKey: true },
  });
  const credential = await navigator.credentials.create({ publicKey });
  if (!(credential instanceof PublicKeyCredential)) throw new Error("No passkey was created");
  const { response } = credential;
  const key = response instanceof AuthenticatorAttestationResponse ? response.getPublicKey() : null;
  if (!key) throw new Error("This browser did not return the passkey's public key");
  return { id: credential.id, publicKey: base64url(new Uint8Array(key)) };
}

export async function signWithPasskey(options: PublicKeyCredentialRequestOptionsJSON): Promise<unknown> {
  const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(options);
  const credential = await navigator.credentials.get({ publicKey });
  if (!(credential instanceof PublicKeyCredential)) throw new Error("The passkey did not sign");
  return credential.toJSON();
}

/** Lets the password manager drop a passkey that nothing will ever use. */
export async function forgetPasskey(rpId: string, credentialId: string): Promise<void> {
  if ("signalUnknownCredential" in PublicKeyCredential) {
    await PublicKeyCredential.signalUnknownCredential({ rpId, credentialId });
  }
}

export function passkeyMessage(error: unknown): string | null {
  if (!(error instanceof DOMException)) return null;
  if (error.name === "NotAllowedError") return "The passkey prompt was closed or ran out of time. Nothing was created, so you can sign again";
  if (error.name === "SecurityError") return "Passkeys only work at the http://localhost address shown in the terminal";
  return error.name === "TimeoutError" ? null : `Your browser could not use a passkey (${error.name}). Nothing was created. Try another browser`;
}
