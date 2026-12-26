import test from 'node:test';
import assert from 'node:assert/strict';
import {carryCourseModule,carryCourseNavigation,carryNetworkOrigin,markNetworkDeparture,networkReturnHref,
 networkSearchHref,networkWithoutSearchHref,requestsNetworkSearch} from '../modules/study/network-return-route.js';

const root='https://example.test/deutsch-a1-kurs-web/';
const map=root+'faehigkeiten-baum.html';
const query=(href)=>Object.fromEntries(new URL(href).searchParams);

test('hub search opens the normal selected map with no return, query text, hash or unrelated data',()=>{
 const start=root+'?netz-ursprung=all&netz-gruppen=v2-voll&netz-gesten=b&netz-schritte=v3&foo=private&netz-zurueck=1#start';
 const url=new URL(networkSearchHref(start));
 assert.equal(url.origin+url.pathname,map);assert.equal(url.hash,'');
 assert.deepEqual(query(url),{'netz-v4':'all','netz-gruppen':'v2-voll','netz-gesten':'b','netz-schritte':'v3','netz-suche':'1'});
 assert.deepEqual(query(networkSearchHref(root+'#start')),{'netz-v4':'all','netz-gruppen':'v2-voll','netz-suche':'1'});
 assert.equal(networkSearchHref('javascript:foo'),'./faehigkeiten-baum.html');
 assert.equal(networkSearchHref('invalid'),'./faehigkeiten-baum.html');
});

test('explicit pilot, legacy, classic all scope and gesture survive; trial origin itself is not copied',()=>{
 assert.deepEqual(query(networkSearchHref(root+'?netz-ursprung=pilot&netz-gruppen=v2&netz-gesten=a#start')),
  {'netz-v4':'pilot','netz-gruppen':'v2','netz-gesten':'a','netz-suche':'1'});
 assert.deepEqual(query(networkSearchHref(map+'?netz-v4=legacy&netz-gesten=b#faehigkeiten')),
  {'netz-v4':'legacy','netz-gesten':'b','netz-suche':'1'});
 assert.deepEqual(query(networkSearchHref(root+'?netz-v4=legacy&netz-gesten=b#start')),
  {'netz-v4':'legacy','netz-gesten':'b','netz-suche':'1'});
 assert.deepEqual(query(networkSearchHref(root+'?netz-v4=all&netz-gesten=a#start')),
  {'netz-v4':'all','netz-gesten':'a','netz-suche':'1'});
});

test('marker is fresh, exact and single; hash and true return take precedence, cleaning only removes marker',()=>{
 const href=map+'?netz-v4=all&netz-gruppen=v2-voll&netz-suche=1&netz-gesten=a';
 assert.equal(requestsNetworkSearch(href,'navigate'),true);
 for(const kind of ['reload','back_forward','prerender',null])assert.equal(requestsNetworkSearch(href,kind),false);
 for(const variant of [href+'#faehigkeiten',href+'&netz-zurueck=1',href+'&netz-suche=1',href.replace('=1&','=2&'),root+'?netz-suche=1']) {
  assert.equal(requestsNetworkSearch(variant,'navigate'),false,variant);
 }
 assert.equal(networkWithoutSearchHref(href+'&netz-suche=2#faehigkeiten'),map+'?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=a#faehigkeiten');
 assert.equal(networkWithoutSearchHref(root+'?netz-suche=1'),root+'?netz-suche=1');
});

test('ordinary navigation never exports the marker to course, module or map routes',()=>{
 const href=map+'?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b&netz-suche=1';
 const course=markNetworkDeparture('./#ueben/lesen',href,'all');
 assert.equal(query(course)['netz-ursprung'],'all');
 for(const next of [course,carryCourseNavigation('./#start',href),carryNetworkOrigin('./#ueben/lesen',href),carryCourseModule('./verben/',href),networkReturnHref(undefined,course)]) {
  assert.equal(query(new URL(next,root))['netz-suche'],undefined,next);
 }
});
