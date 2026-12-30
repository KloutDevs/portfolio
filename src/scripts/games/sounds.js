const files = import.meta.glob('../../assets/sounds/*.mp3', { eager: true, query: '?url', import: 'default' });
export default Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').pop().replace('.mp3', ''), url]));
