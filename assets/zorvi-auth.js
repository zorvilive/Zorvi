'use strict';
(() => {
  const register=location.pathname==='/register';
  const $=id=>document.getElementById(id);
  $('authTitle').textContent=register?'Create your account':'Welcome back';
  $('authButton').textContent=register?'Create account':'Sign in';
  $('password').autocomplete=register?'new-password':'current-password';
  $('authSwitch').replaceChildren();
  $('authSwitch').append(document.createTextNode(register?'Already have an account? ':'New to Zorvi? '));
  const link=document.createElement('a');link.href=register?'/login':'/register';link.textContent=register?'Sign in':'Create an account';$('authSwitch').append(link);
  $('authForm').addEventListener('submit',async event=>{
    event.preventDefault();const button=$('authButton');button.disabled=true;$('authStatus').textContent='Connecting…';
    try{
      const response=await fetch(register?'/api/auth/register':'/api/auth/login',{
        method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({email:$('email').value.trim(),password:$('password').value})
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok || !data.user) throw new Error(data.error||'Unable to sign in');
      const wanted=new URLSearchParams(location.search).get('return');
      const target=wanted&&wanted.startsWith('/')&&!wanted.startsWith('//')&&!wanted.includes('\\') ? wanted : '/profile';
      location.assign(target);
    }catch(error){$('authStatus').textContent=error.message;button.disabled=false;}
  });
})();
