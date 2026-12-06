import Head from '@docusaurus/Head';
import {useEffect} from 'react';

type WorkspaceDocsRedirectProps = {
  target: string;
  title: string;
};

export default function WorkspaceDocsRedirect({target, title}: WorkspaceDocsRedirectProps) {
  const targetUrl = `${target}/`;

  useEffect(() => {
    window.location.replace(`${targetUrl}${window.location.search}${window.location.hash}`);
  }, [targetUrl]);

  return (
    <>
      <Head>
        <title>{title} | Atelier Yuu</title>
        <meta name="robots" content="noindex" />
        <link rel="canonical" href={`https://atelier-yuu.dev${targetUrl}`} />
      </Head>
      <main>
        <h1>ページを移動しました</h1>
        <p><a href={targetUrl}>{title}を開く</a></p>
      </main>
    </>
  );
}
