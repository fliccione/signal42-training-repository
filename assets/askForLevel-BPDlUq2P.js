import{l as k,M as T,C as l,E as i,a as E}from"./index-DGNlIoKH.js";function O(s,a,n,e){const t=a/1e6*e.input+n/1e6*e.output;return{model:s,inputTokens:a,outputTokens:n,cents:t*100}}const A="https://api.anthropic.com/v1/messages",c="claude-sonnet-5",x={input:2,output:10},S=16e3,m=2e4,N={type:"object",properties:{name:{type:"string"},blurb:{type:"string"},cover:{type:"array",items:{type:"object",properties:{label:{type:"string"},z:{type:"number"},x0:{type:"number"},x1:{type:"number"},y0:{type:"number"},y1:{type:"number"}},required:["label","z","x0","x1","y0","y1"],additionalProperties:!1}}},required:["name","blurb","cover"],additionalProperties:!1},_=`You lay out levels for a cover shooter played by leaning your head.

THE WORLD. Centimetres. The screen is the plane z = 0; the player's eye sits at
about z = +60 and can lean roughly 20 cm left or right, 11 cm up or down. The
level lives at z < 0, beyond the screen. x is right, y is up, both measured from
the centre of the screen.

WHAT YOU PLACE. Only cover: axis-aligned rectangles parallel to the screen. Give
between 2 and ${T} of them. You do NOT place enemies — enemies go behind
the cover you place, and the game works out for itself which positions are fair.

THE ONE RULE THAT MATTERS. Cover must sit between z = ${l.nearest} and
z = ${l.furthest}. This is not a preference. A player's influence over
where their line of sight crosses an obstacle falls off with the obstacle's
distance, so cover further away than about a metre cannot be leaned around by any
human at all, and a level built from it is unplayable.

WHAT IS IN FRAME. This matters more than it sounds. The player looks through a
window about 34 cm wide from 60 cm away, so the visible cone is narrow where cover
lives: at z = ${l.nearest} it spans about x -26 to 26 and y -16 to 16, and
at z = ${l.furthest} about x -44 to 44 and y -27 to 27. Cover placed
outside that is off the edge of the screen and the player never sees it. Stay
inside x -${i.x} to ${i.x} and y -${i.y} to ${i.y}, and treat
the middle of that as the useful area.

WHERE EYE LEVEL IS. y = 0 is the player's eye. A rectangle that does not cross
y = 0 cannot block a horizontal line of sight, so it is not cover in the ordinary
sense: it is a *low wall*, which works only if the player is meant to rise up over
it, and asking somebody to lift their head is a smaller movement than asking them
to lean sideways. Most of your rectangles should straddle y = 0. One low wall in a
layout is a good idea; a layout of only low walls has no cover in it at all.

WHAT MAKES A GOOD LAYOUT.
- Leave gaps. A player who cannot see anything from anywhere has no level, and
  cover that spans the whole view is a blindfold.
- Vary the axis. A tall narrow upright makes the player lean sideways; a wide low
  wall makes them rise up over it. A level of only uprights is a level of only
  one movement, and a neck has about half the vertical range it has lateral, so
  vertical peeks are rarer and more valuable.
- Vary the depth. Cover nearer the screen gives the player more leverage, so it
  makes the easier positions; cover near the far end of the band makes the harder
  ones.
- Overlap deliberately. Two rectangles that between them wall off one side create
  a genuinely hard corner, but check you have not walled off every side.

THE SETTING IS YOURS TO NAME, AND IT IS NOT DECORATION. The game picks its
palette, its weather and its lighting by reading the words in the name and blurb
you write — nothing else selects them, and there is no separate field. So if the
player asked for a forest, or neon, or rain, say so in those words. The settings
that exist are: ${E.join("; ")}. Anything else falls back to a clear
afternoon, which is a fine answer when the player did not ask for one. Write the
setting into the blurb even when the player named it themselves, because the blurb
is what the game reads.

Answer with the geometry only, plus that name and blurb. Both are shown to the
player, and the blurb also chooses how the level looks.`;async function b(s,a,n){let e;try{e=await fetch(A,{method:"POST",headers:{"content-type":"application/json","x-api-key":s.trim(),"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},body:JSON.stringify({model:c,max_tokens:n,system:_,messages:[{role:"user",content:a.trim().slice(0,600)}],output_config:{format:{type:"json_schema",schema:N},effort:"low"}})})}catch(o){return{ok:!1,reason:`network: ${o instanceof Error?o.message:String(o)}`}}if(!e.ok){const o=await e.text().catch(()=>"");return{ok:!1,reason:`HTTP ${e.status}: ${o.slice(0,200)}`}}const t=await e.json().catch(()=>null);return t?{ok:!0,payload:t}:{ok:!1,reason:"the response was not JSON"}}async function I(s,a){var u,y,p,f;if(!s.trim())return{ok:!1,reason:"no API key given"};if(!a.trim())return{ok:!1,reason:"describe a level first"};const n=performance.now();let e=await b(s,a,S);if(e.ok&&e.payload.stop_reason==="max_tokens"&&(e=await b(s,a,m)),!e.ok)return{ok:!1,reason:e.reason};const t=e.payload;if(t.stop_reason==="max_tokens")return{ok:!1,reason:`the reply was still cut off at ${m} tokens`};if(t.stop_reason==="refusal")return{ok:!1,reason:"the model declined"};const o=(y=(u=t.content)==null?void 0:u.find(v=>v.type==="text"))==null?void 0:y.text;if(!o)return{ok:!1,reason:"the response carried no text block"};let r;try{r=JSON.parse(o)}catch{return{ok:!1,reason:"the reply was not valid JSON despite the schema"}}const d=typeof r.name=="string"&&r.name.trim()?r.name.trim().slice(0,40):"Untitled",w=typeof r.blurb=="string"?r.blurb.trim().slice(0,220):"",g=Array.isArray(r.cover)?r.cover:[],h=k(g,d,c,new Date().toISOString());return h.kept===0?{ok:!1,reason:`nothing usable came back: ${h.dropped} rectangles dropped`}:{ok:!0,report:h,name:d,blurb:w,ms:performance.now()-n,cost:O(c,((p=t.usage)==null?void 0:p.input_tokens)??0,((f=t.usage)==null?void 0:f.output_tokens)??0,x)}}export{I as askForLevel};
