import { domAnimation, LazyMotion, MotionConfig } from 'framer-motion';
import { caseStudies, experience, projectSlug, workSlug } from './data/content';
import type { OpenSourceRepo } from './data/opensource';
import type { PaperDetail } from './data/papers';
import { Footer, LinkLine, Nav } from './components/home/chrome';
import { Descent } from './components/home/Descent';
import { NotFound, PaperPage, ProjectPage, WorkPage } from './components/home/Detail';
import { PublicationsList } from './components/home/Publications';
import { CatToast, useConsoleCat } from './components/home/PixelCat';
import { WorldStrip } from './components/home/World';
import { Resume } from './components/Resume';
import { depthOf } from './world/strip';

type Props =
  | { page: 'home'; openSource: OpenSourceRepo[] }
  | { page: 'publications' }
  | { page: 'work'; slug: string }
  | { page: 'paper'; paper: PaperDetail }
  | { page: 'project'; slug: string }
  | { page: 'notfound' };

/**
 * The whole site is one React island (server-rendered by Astro, then hydrated).
 * Home is the descent (Descent.tsx); every other page opens on a strip of the same world.
 * The Resume overlay stays mounted on every page: `#resume` opens it and
 * `#resume-print` is what hq's CV printer loads.
 */
// getStaticPaths only emits known slugs, so a miss is a build bug, not a 404.
function findWork(slug: string) {
  const work = experience.find((e) => workSlug(e) === slug);
  if (!work) throw new Error(`No experience entry for /work/${slug}`);
  return work;
}

function findProject(slug: string) {
  const p = caseStudies.find((x) => projectSlug(x) === slug);
  if (!p) throw new Error(`No case study for /projects/${slug}`);
  return p;
}

/** Which part of the world an inner page opens on: its subject's year, as on the home page. */
function depth(props: Exclude<Props, { page: 'home' }>) {
  switch (props.page) {
    case 'work':
      return depthOf(findWork(props.slug).date);
    case 'project':
      return depthOf(findProject(props.slug).years);
    case 'paper':
      return depthOf(props.paper.pub.date);
    case 'publications':
      return 'reef';
    case 'notfound':
      return 'camp';
  }
}

function Inner(props: Exclude<Props, { page: 'home' }>) {
  return (
    <>
      <WorldStrip depth={depth(props)} {...(props.page === 'notfound' && { tall: true, cat: 'notfound' })} />
      <div className="page">
        <main id="main-content">
          {props.page === 'work' ? (
            <WorkPage e={findWork(props.slug)} />
          ) : props.page === 'project' ? (
            <ProjectPage p={findProject(props.slug)} />
          ) : props.page === 'paper' ? (
            <PaperPage paper={props.paper} />
          ) : props.page === 'notfound' ? (
            <NotFound />
          ) : (
            <PublicationsList />
          )}
        </main>
        <Footer>
          <LinkLine className="mb-5" />
        </Footer>
      </div>
    </>
  );
}

function App(props: Props) {
  useConsoleCat();
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <Nav current={props.page} />
        {props.page === 'home' ? <Descent openSource={props.openSource} /> : <Inner {...props} />}
        <CatToast />
        <Resume />
      </MotionConfig>
    </LazyMotion>
  );
}

export default App;
