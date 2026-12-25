const $=id=>document.getElementById(id),client='__CLIENT__';
let session,token,view,timer;
async function cognito(action,params){
 const res=await fetch('https://cognito-idp.ap-northeast-1.amazonaws.com/',{method:'POST',headers:{
 'Content-Type':'application/x-amz-json-1.1','X-Amz-Target':'AWSCognitoIdentityProviderService.'+action},
 body:JSON.stringify({ClientId:client,...params})});
 if(!res.ok)throw Error();
 return res.json();
}
$('login').querySelector('form').onsubmit=async e=>{
 e.preventDefault();$('enter').disabled=true;$('error').textContent='';
 try{
 if(!session){
 const challenge=await cognito('InitiateAuth',{AuthFlow:'USER_PASSWORD_AUTH',AuthParameters:{USERNAME:'reviewer',PASSWORD:$('password').value}});
 if(challenge.ChallengeName!=='SOFTWARE_TOKEN_MFA'||!challenge.Session)throw Error();
 session=challenge.Session;$('password').disabled=true;$('password').parentElement.hidden=true;
 $('otpLabel').hidden=false;$('otp').required=true;$('otp').focus();$('enter').textContent='ログイン';
 }else{
 const result=await cognito('RespondToAuthChallenge',{ChallengeName:'SOFTWARE_TOKEN_MFA',Session:session,ChallengeResponses:{USERNAME:'reviewer',SOFTWARE_TOKEN_MFA_CODE:$('otp').value}});
 token=result.AuthenticationResult.AccessToken;session=null;
 $('login').hidden=true;$('out').hidden=false;$('panel').hidden=false;await refresh();
 }
 }catch{$('error').textContent='ログインできませんでした。入力を確認し、期限切れの場合はページを開き直してください。'}
 finally{$('password').value='';$('otp').value='';$('enter').disabled=false}
};
$('out').onclick=()=>{token=null;location.reload()};
const stages={initial:'初期確認中',ready:'本番接続済み',queued:'本番反映の受付済み',checking:'GitHubで検証中',publishing:'公開処理中',published:'本番反映済み',failed:'反映を確認できませんでした'};
function slots(doc){
 const rows=new Map();
 for(const p of [...doc?.posts??[]].sort((a,b)=>a.publishedAt.localeCompare(b.publishedAt))){
  for(const [day,row] of Object.entries(p.changes)) [...row].forEach((v,i)=>{
   if(v==='-')return;
   const k=p.month+'-'+day+' '+['午前 9〜12時','午後 13〜17時','夜間 18〜21時'][i];
   const old=rows.get(k);
   rows.set(k,{at:p.publishedAt,value:old?.at===p.publishedAt&&old.value!==v?'U':v});
  });
 }
 return new Map([...rows].map(([k,{value}])=>[k,{A:'一般開放',P:'利用不可',U:'要確認'}[value]]));
}
function list(id,values){
 $(id).replaceChildren(...values.map(text=>{const li=document.createElement('li');li.textContent=text;return li}));
}
async function refresh(action){
 clearTimeout(timer);$('publish').hidden=true;$('reload').disabled=true;$('error').textContent='';
 try{
 const res=await fetch('/state',{method:action?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
 body:action?JSON.stringify({action,version:view.version,sha:view.proposed.sha}):undefined});
 if(!res.ok)throw Error(res.status===409?'予定が更新されました。状態を更新してください。':'状態を取得できません。ログインから15分経過した場合は再ログインしてください。');
 if(action)return await refresh();
 view=await res.json();
 const busy=['initial','queued','checking','publishing'].includes(view.stage);
 $('status').textContent=stages[view.stage];$('pr').hidden=!view.pr;
 if(view.pr)$('pr').href='https://github.com/subaru44k/itsrunnew/pull/'+view.pr;
 const before=slots(view.live),after=slots(busy?view.target:view.proposed?.doc);
 const diff=[...new Set([...after.keys(),...before.keys()])].filter(k=>before.get(k)!==after.get(k))
   .map(k=>k+'　'+(before.get(k)??'上書きなし')+' → '+(after.get(k)??'取消（公式に戻す）'));
 const valid=busy?!!view.target:!!view.proposed;
 list('diff',valid?diff:[]);list('live',before.size?[...before].map(([k,v])=>k+'　'+v):['登録はありません']);
 $('info').textContent=!valid?'審査結果を確認できません。審査の完了後に再度お試しください。':diff.length?diff.length+'枠の変更があります。':'変更はありません。';
 $('publish').hidden=!(view.canSubmit||view.canRetry);
 $('publish').textContent=view.canRetry?'本番反映を再試行':diff.length+'枠の変更を本番に反映';
 if(busy)timer=setTimeout(()=>refresh(),20000);
 }catch(error){$('error').textContent=error.message}finally{$('reload').disabled=false}
}
$('reload').onclick=()=>refresh();
$('publish').onclick=()=>{if(confirm('定期開放より承認済みの予定を優先します。原本と変更内容を確認し、一般公開しますか？\n検索結果と競技場詳細の両方に反映されます。'))refresh(view.canRetry?'retry':'publish')};
