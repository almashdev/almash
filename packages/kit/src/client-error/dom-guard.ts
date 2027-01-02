// The script each brand puts in <head> before React runs (its DomGuard). Plain text with no imports, in words old phones
// know, so nothing in it can stop the page. Unit tested with a small page of its own in dom-guard.test.ts.

/** The words a report starts with when only another script made the page differ. clientErrorKind reads them as foreign. */
export const BY_OTHERS = 'Another script changed the page before it woke: ';

/** Browser translation replaces React's text nodes with its own; React then removes or inserts beside a node that moved and
 *  the page throws NotFoundError. Inlined in <head> before React runs, this makes removeChild and insertBefore forgiving
 *  for such a node (React issue 11538). Installed once; each rescue is counted on window.__almashDomGuard. */
const TRANSLATED = String.raw`(function(w){try{
var N=w.Node;if(typeof N!=='function'||!N.prototype||w.__almashDomGuard)return;w.__almashDomGuard={rescued:0};
var P=N.prototype,rc=P.removeChild,ib=P.insertBefore;
P.removeChild=function(c){if(c&&c.parentNode!==this){w.__almashDomGuard.rescued++;return c;}return rc.apply(this,arguments);};
P.insertBefore=function(n,r){if(r&&r.parentNode!==this){w.__almashDomGuard.rescued++;return ib.call(this,n,null);}return ib.apply(this,arguments);};
}catch(e){}})(window);`;

/** A page that differs from what the server sent (React #418, #423, #425; REQ-154, from CarmaCars REQ-542 and REQ-1302). React names no
 *  part of it and draws it again, so the cause is gone before anyone looks. This listens first and puts two things in the error's own
 *  message, which every later listener reads: where the page differs, and BY_OTHERS in front when a browser extension or an app's own
 *  browser is the whole cause. It stops 15 seconds after the page loaded.
 *  put: what another script put in the page before React began. The browser's reader only adds at the end of an element that is still
 *  open (par: where each one stood then, a streamed part moves later), so a node put before another one, or in an element that was
 *  already closed, is not from our HTML. Left out: the head, React's own streamed parts (they go before a comment or a template) and,
 *  directly in <body>, what React walks past there without an error: anything but a text, or a div before a div of ours (nx: what stood
 *  after each one). Such a node is not the cause, so it never excuses a difference of ours.
 *  A script of our own that adds elements before React runs counts as another script: a brand never does that.
 *  diff: the first place where what React took out and what it put in are not the same. others: nothing differs once put is left out.
 *  last: two parts that React draws again in one go are two errors over the same changes.
 *  An element is named by its tag and its first class, never by an id, which can hold whose row it is. A text is its shape only: each
 *  word is "a" or "A", each digit 9. */
const CHANGED = String.raw`(function(w){try{
if(w.__almashWatch||typeof w.MutationObserver!=='function')return;w.__almashWatch=true;
var D=w.document,BY='${BY_OTHERS}',q=[],on=true,last=[],A=function(l){return Array.prototype.slice.call(l)};
var o=new w.MutationObserver(function(rs){if(!on)return;if(D.body&&Object.keys(D.body).some(function(k){return k.indexOf('__react')===0}))on=false;else q.push(rs)});
o.observe(D,{childList:true,subtree:true});
function put(){var b=D.body,shut=new w.WeakSet(),par=new w.WeakMap(),nx=new w.WeakMap(),p=[],parts=w.$RC||w.$RS;
q.forEach(function(rs){rs.forEach(function(r){var x=r.nextSibling,late=!!x&&!(parts&&(x.nodeType===8||x.nodeName==='TEMPLATE'));if(r.previousSibling)shut.add(r.previousSibling);
if(!r.addedNodes.length)return;A(r.addedNodes).forEach(function(n){par.set(n,r.target)});
for(var t=r.target,i=0;t&&t!==b&&i<100;t=par.get(t)||t.parentNode,i++){if(t.nodeName==='HEAD'||t.nodeName==='HTML')return;if(!x&&shut.has(t))late=true}
if(late)A(r.addedNodes).forEach(function(n){var y=x;if(r.target===b){nx.set(n,x);for(i=0;y&&nx.has(y)&&i<100;i++)y=nx.get(y)}
if(p.length<20&&(r.target===b?n.nodeType===3||n.nodeName==='DIV'&&!!y&&y.nodeName==='DIV':n.nodeType!==8))p.push(n)})})});return p}
function shape(s){return (s||'').replace(new RegExp('\\p{L}[\\p{L}\\p{M}]*','gu'),function(x){var c=x.charAt(0);return c!==c.toLowerCase()?'A':'a'}).replace(new RegExp('\\p{N}','gu'),'9').replace(/[^\x20-\x7e]/g,function(c){return '\\u'+c.charCodeAt(0).toString(16)}).slice(0,60)}
function name(n){if(n.nodeType!==1)return n.nodeType===3?'text':'comment';var c=((n.getAttribute&&n.getAttribute('class')||'').trim().split(/\s+/)[0]||'').slice(0,40);return n.nodeName.toLowerCase()+(c?'['+c+']':'')}
function some(n,f){return f(n)||A(n.childNodes).some(function(c){return some(c,f)})}
function first(a,b,path,skip){var up=path.slice(-6).join(' > '),me=path.concat(name(a)),at=me.slice(-6).join(' > ');
if(a.nodeName!==b.nodeName)return up+': server '+name(a)+', browser '+name(b);
if(a.nodeType===3)return a.nodeValue===b.nodeValue?null:up+': server "'+shape(a.nodeValue)+'", browser "'+shape(b.nodeValue)+'"';
var kids=function(n){return A(n.childNodes).filter(function(c){return skip.indexOf(c)<0&&(c.nodeType===1||c.nodeType===3&&!!c.nodeValue)})},x=kids(a),y=kids(b);
for(var i=0;i<Math.max(x.length,y.length);i++){if(!y[i])return at+': only on the server '+name(x[i]);if(!x[i])return at+': only in the browser '+name(y[i]);
var d=first(x[i],y[i],me,skip);if(d)return d}return null}
function all(rs,k){return rs.reduce(function(l,r){return l.concat(A(r[k]))},[])}
function diff(rs,skip){var els=function(k,unseen){return all(rs,k).filter(function(n){return n.nodeType===1&&skip.indexOf(n)<0&&/^(link|script|style|meta|title|template)$/i.test(n.nodeName)===!!unseen})};
var from=function(n,k){return rs.filter(function(r){return A(r[k]).indexOf(n)>=0})[0].target};
var added=els('addedNodes'),removed=els('removedNodes'),alone=null,i,j,d;
for(i=0;i<removed.length;i++){for(j=0;j<added.length&&name(added[j])!==name(removed[i]);j++);
if(j===added.length){alone=alone||removed[i];continue}d=first(removed[i],added.splice(j,1)[0],[],skip);if(d)return d}
if(!alone&&!added.length){
if(!skip.length&&removed.length&&!all(rs,'removedNodes').some(function(n){return some(n,function(c){return c.nodeType===8&&/^\/?[$&]/.test(c.nodeValue||'')})}))return "nothing that shows: the page had lost React's comments";
var again=els('addedNodes',true).map(name),gone=els('removedNodes',true).filter(function(n){var k=again.indexOf(name(n));if(k>=0)again.splice(k,1);return k<0&&!/^(head|html|body|#document)$/i.test(from(n,'removedNodes').nodeName)}).pop();
return gone?name(from(gone,'removedNodes'))+': only on the server '+name(gone)+' (unseen)':null}
var n=alone||added[0];return name(from(n,alone?'removedNodes':'addedNodes'))+': only '+(alone?'on the server ':'in the browser ')+name(n)}
function others(rs,skip){if(!skip.length||!all(rs,'removedNodes').some(function(n){return some(n,function(c){return skip.indexOf(c)>=0})}))return false;
var texts=function(k){return JSON.stringify(all(rs,k).filter(function(n){return n.nodeType===3&&!!n.nodeValue&&skip.indexOf(n)<0}).map(function(n){return n.nodeValue}))};
return diff(rs,skip)===null&&texts('removedNodes')===texts('addedNodes')}
w.addEventListener('error',function(e){var er=e.error,m=String(er&&er.message||e.message||'');if(!/^(Uncaught )?(Error: )?Minified React error #4(18|23|25)\b/.test(m))return;
var rs=o.takeRecords(),at=null,by=false;if(rs.length){last=rs;w.setTimeout(function(){last=[]},0)}else rs=last;
try{at=diff(rs,[]);var p=put();by=others(rs,p);if(!by&&p.length)at=diff(rs,p)||at}catch(x){}
m=(by?BY:'')+(at?m.replace(/;[\s\S]*$/,'')+' at '+at.slice(0,220):m);
try{if(er)er.message=m}catch(x){}try{Object.defineProperty(e,'message',{value:m})}catch(x){}});
w.addEventListener('load',function(){w.setTimeout(function(){o.disconnect();on=false;q=[]},15000)});
w.setTimeout(function(){o.disconnect();on=false;q=[]},60000);
}catch(e){}})(window);`;

/** Both, in one script: a brand renders this one and nothing else. */
export const DOM_GUARD_SCRIPT = TRANSLATED + CHANGED;
