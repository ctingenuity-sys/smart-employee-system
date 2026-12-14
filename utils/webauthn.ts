// تحويل ArrayBuffer إلى Base64URL String (مطلوب لـ WebAuthn)
export const bufferToBase64URLString = (buffer: ArrayBuffer): string => {
    const bytes = new Uint8Array(buffer);
    let str = '';
    for (const charCode of bytes) {
        str += String.fromCharCode(charCode);
    }
    return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
};

// تحويل Base64URL String إلى ArrayBuffer
export const base64URLStringToBuffer = (base64URLString: string): ArrayBuffer => {
    const base64 = base64URLString.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLen);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
};

export interface WebAuthnRegistrationJSON {
    id: string;
    rawId: string;
    type: PublicKeyCredentialType;
    authenticatorAttachment?: AuthenticatorAttachment | null;
    clientExtensionResults: AuthenticationExtensionsClientOutputs;
    response: {
        clientDataJSON: string;
        attestationObject: string;
        transports?: string[];
        authenticatorData?: string;
        publicKey?: string;
        publicKeyAlgorithm?: number;
    };
}

export interface WebAuthnAuthenticationJSON {
    id: string;
    rawId: string;
    type: PublicKeyCredentialType;
    authenticatorAttachment?: AuthenticatorAttachment | null;
    clientExtensionResults: AuthenticationExtensionsClientOutputs;
    response: {
        clientDataJSON: string;
        authenticatorData: string;
        signature: string;
        userHandle?: string;
    };
}

const mapWebAuthnError = (e: any, isRegister: boolean): Error => {
    if (e?.name === 'NotAllowedError') {
        return new Error(
            isRegister
                ? 'تم إلغاء العملية أو فشل التعرف على البصمة. يرجى المحاولة وتأكيد قفل الشاشة.'
                : 'فشل التحقق. هذا الجهاز غير مطابق للبصمة المسجلة، أو تم إلغاء الطلب.'
        );
    }
    if (e?.name === 'InvalidStateError') {
        return new Error('هذا الجهاز مسجل أو غير مطابق لهذا المستخدم.');
    }
    if (e?.name === 'SecurityError') {
        return new Error('خطأ أمان النطاق أثناء التحقق من البصمة.');
    }
    return e instanceof Error ? e : new Error('فشل التحقق من هوية الجهاز.');
};

// 1. تسجيل الجهاز باستخدام التحدي الصادر من الخادم (للتوقيع والتشفير الكامل)
export const registerDeviceWithChallenge = async (optionsJSON: any): Promise<WebAuthnRegistrationJSON> => {
    if (!window.PublicKeyCredential) {
        throw new Error('المتصفح لا يدعم المصادقة البيومترية (WebAuthn).');
    }

    const publicKey: PublicKeyCredentialCreationOptions = {
        challenge: base64URLStringToBuffer(optionsJSON.challenge),
        rp: {
            name: optionsJSON.rp?.name || 'Smart Employee System',
            id: optionsJSON.rp?.id || window.location.hostname,
        },
        user: {
            id: base64URLStringToBuffer(optionsJSON.user.id),
            name: optionsJSON.user.name,
            displayName: optionsJSON.user.displayName || optionsJSON.user.name,
        },
        pubKeyCredParams: optionsJSON.pubKeyCredParams || [
            { alg: -7, type: 'public-key' },
            { alg: -257, type: 'public-key' },
        ],
        excludeCredentials: Array.isArray(optionsJSON.excludeCredentials)
            ? optionsJSON.excludeCredentials.map((c: any) => ({
                  id: base64URLStringToBuffer(c.id),
                  type: 'public-key',
                  transports: c.transports,
              }))
            : [],
        authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'discouraged',
            requireResidentKey: false,
            ...(optionsJSON.authenticatorSelection || {}),
        },
        timeout: optionsJSON.timeout || 60000,
        attestation: optionsJSON.attestation || 'none',
    };

    try {
        const credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
        if (!credential) {
            throw new Error('لم يتم إنشاء بصمة الجهاز.');
        }

        const resp = credential.response as AuthenticatorAttestationResponse;
        const rawIdB64 = bufferToBase64URLString(credential.rawId);

        const serialized: WebAuthnRegistrationJSON = {
            id: rawIdB64,
            rawId: rawIdB64,
            type: credential.type as PublicKeyCredentialType,
            authenticatorAttachment: (credential as any).authenticatorAttachment ?? null,
            clientExtensionResults: credential.getClientExtensionResults ? credential.getClientExtensionResults() : {},
            response: {
                clientDataJSON: bufferToBase64URLString(resp.clientDataJSON),
                attestationObject: bufferToBase64URLString(resp.attestationObject),
                transports: typeof resp.getTransports === 'function' ? resp.getTransports() : ['internal'],
            },
        };

        if (typeof (resp as any).getAuthenticatorData === 'function') {
            const authData = (resp as any).getAuthenticatorData();
            if (authData) serialized.response.authenticatorData = bufferToBase64URLString(authData);
        }
        if (typeof (resp as any).getPublicKey === 'function') {
            const pk = (resp as any).getPublicKey();
            if (pk) serialized.response.publicKey = bufferToBase64URLString(pk);
        }
        if (typeof (resp as any).getPublicKeyAlgorithm === 'function') {
            serialized.response.publicKeyAlgorithm = (resp as any).getPublicKeyAlgorithm();
        }

        return serialized;
    } catch (e: any) {
        throw mapWebAuthnError(e, true);
    }
};

// 2. التحقق من الجهاز باستخدام التحدي الصادر من الخادم (للتوقيع المشفر)
export const verifyDeviceWithChallenge = async (optionsJSON: any): Promise<WebAuthnAuthenticationJSON> => {
    if (!window.PublicKeyCredential) {
        throw new Error('WebAuthn not supported');
    }

    const publicKey: PublicKeyCredentialRequestOptions = {
        challenge: base64URLStringToBuffer(optionsJSON.challenge),
        rpId: optionsJSON.rpId || window.location.hostname,
        allowCredentials: Array.isArray(optionsJSON.allowCredentials)
            ? optionsJSON.allowCredentials.map((c: any) => ({
                  id: base64URLStringToBuffer(c.id),
                  type: 'public-key',
                  transports: c.transports || ['internal'],
              }))
            : [],
        userVerification: 'required',
        timeout: optionsJSON.timeout || 60000,
    };

    try {
        const assertion = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null;
        if (!assertion) {
            throw new Error('فشل التحقق من البصمة.');
        }

        const resp = assertion.response as AuthenticatorAssertionResponse;
        const rawIdB64 = bufferToBase64URLString(assertion.rawId);

        const result: WebAuthnAuthenticationJSON = {
            id: rawIdB64,
            rawId: rawIdB64,
            type: assertion.type as PublicKeyCredentialType,
            authenticatorAttachment: (assertion as any).authenticatorAttachment ?? null,
            clientExtensionResults: assertion.getClientExtensionResults ? assertion.getClientExtensionResults() : {},
            response: {
                clientDataJSON: bufferToBase64URLString(resp.clientDataJSON),
                authenticatorData: bufferToBase64URLString(resp.authenticatorData),
                signature: bufferToBase64URLString(resp.signature),
            },
        };

        if (resp.userHandle) {
            result.response.userHandle = bufferToBase64URLString(resp.userHandle);
        }

        return result;
    } catch (e: any) {
        console.error('WebAuthn Verify Error', e);
        throw mapWebAuthnError(e, false);
    }
};

// 3. دوال التوافق المحلي (تُستخدم عند وضع عدم الاتصال Offline فقط)
export const registerDevice = async (uid: string, displayName?: string): Promise<string> => {
    if (!window.PublicKeyCredential) {
        throw new Error('المتصفح لا يدعم المصادقة البيومترية (WebAuthn).');
    }

    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);

    const publicKey: PublicKeyCredentialCreationOptions = {
        challenge,
        rp: {
            name: 'Smart Employee System',
            id: window.location.hostname,
        },
        user: {
            id: new TextEncoder().encode(uid),
            name: displayName || uid,
            displayName: displayName || uid,
        },
        pubKeyCredParams: [
            { alg: -7, type: 'public-key' },
            { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'discouraged',
            requireResidentKey: false,
        },
        timeout: 60000,
        attestation: 'none',
    };

    try {
        const credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential;
        return `WA_${bufferToBase64URLString(credential.rawId)}`;
    } catch (e: any) {
        throw mapWebAuthnError(e, true);
    }
};

export const verifyDevice = async (credentialId: string): Promise<boolean> => {
    if (!window.PublicKeyCredential) {
        throw new Error('WebAuthn not supported');
    }

    const rawId = credentialId.startsWith('WA_') ? credentialId.substring(3) : credentialId;
    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);

    const publicKey: PublicKeyCredentialRequestOptions = {
        challenge,
        allowCredentials: [
            {
                id: base64URLStringToBuffer(rawId),
                type: 'public-key',
                transports: ['internal'],
            },
        ],
        userVerification: 'required',
        timeout: 60000,
    };

    try {
        const assertion = await navigator.credentials.get({ publicKey });
        return !!assertion;
    } catch (e: any) {
        console.error('WebAuthn Verify Error', e);
        throw mapWebAuthnError(e, false);
    }
};
