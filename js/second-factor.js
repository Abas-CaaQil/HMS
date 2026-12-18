import {getMultiFactorResolver,TotpMultiFactorGenerator as TOTP,multiFactor,reauthenticateWithCredential,EmailAuthProvider} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

export async function challenge(auth,error){
  if(error.code!=="auth/multi-factor-auth-required")throw error;
  const resolver=getMultiFactorResolver(auth,error);
  const factor=resolver.hints.find(x=>x.factorId===TOTP.FACTOR_ID);
  if(!factor)throw Error("This sign-in method requires a different second factor.");
  const code=prompt("Enter the current six-digit code from your authenticator app.")?.trim();
  if(!/^\d{6}$/.test(code||""))throw Error("Authenticator verification cancelled.");
  return resolver.resolveSignIn(TOTP.assertionForSignIn(factor.uid,code));
}

export function enroll(user,open,escape){
  if(!user.emailVerified)throw Error("Verify the sign-in email before setting up an authenticator.");
  const account=multiFactor(user);
  if(account.enrolledFactors.some(x=>x.factorId===TOTP.FACTOR_ID))return open("Authenticator","<p>An authenticator is already enrolled for this sign-in.</p>");
  open("Set up authenticator",'<label class="wide">Current password<input required type="password" name="password" autocomplete="current-password"></label>',async ({password})=>{
    await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,password));
    let secret;
    try{secret=await TOTP.generateSecret(await account.getSession());}
    catch{throw Error("Authenticator setup unavailable. Check the connection and Firebase Identity Platform settings.");}
    open("Confirm authenticator",`<p class="wide">Add a time-based account for DaryeelHub in your authenticator. Enter this private setup key on your device only.</p><code class="wide" translate="no">${escape(secret.secretKey)}</code>
      <label class="wide">Six-digit code<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" required></label>`,async ({code})=>{
      await account.enroll(TOTP.assertionForEnrollment(secret,code),"DaryeelHub");
      return "Authenticator enabled.";
    });
    const modal=document.querySelector("#dialog");
    const key=modal.querySelector("code");
    const clear=()=>{if(modal.open&&key.isConnected)return;key.textContent="";modal.removeEventListener("close",clear);};
    modal.addEventListener("close",clear);
    return "Complete the verification step.";
  });
}
