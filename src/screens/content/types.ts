export interface PostContent {
  id: number;
  title: string;
  body: string;
  /** Absolute paths of images stored by the backend. */
  imagePaths: string[];
  /** UTC "YYYY-MM-DD HH:MM:SS" */
  createdAt: string;
  updatedAt: string;
}
