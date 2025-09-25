import { Mark, mergeAttributes, Range } from "@tiptap/core";
import { Mark as PMMark } from "@tiptap/pm/model";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    comment: {
      /**
       * Set a comment (add)
       */
      setComment: (commentId: string) => ReturnType;
      /**
       * Unset a comment (remove)
       */
      unsetComment: (commentId: string) => ReturnType;
    };
  }
}

export interface MarkWithRange {
  mark: PMMark;
  range: Range;
}

export interface CommentOptions {
  HTMLAttributes: Record<string, any>;
  // The onCommentActivated callback is called when the selection changes.
  onCommentActivated: (commentId: string | null) => void;
}

export interface CommentStorage {
  activeCommentId: string | null;
}

export const CommentExtension = Mark.create<CommentOptions, CommentStorage>({
  name: "comment",

  addOptions() {
    return {
      HTMLAttributes: {},
      onCommentActivated: () => {},
    };
  },

  addAttributes() {
    return {
      commentId: {
        default: null,
        // The parseHTML attribute is used to parse the commentId from the HTML.
        parseHTML: (el) =>
          (el as HTMLSpanElement).getAttribute("data-comment-id"),
        // The renderHTML attribute is used to render the commentId to the HTML.
        renderHTML: (attrs) => ({ "data-comment-id": attrs.commentId }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "span[data-comment-id]",
        // The getAttrs function is used to extract the commentId from the HTML.
        // In TipTap 3, returning null from getAttrs will cause the mark to be skipped.
        // We now return the commentId if it exists, or false otherwise.
        getAttrs: (el) =>
          (el as HTMLSpanElement).getAttribute("data-comment-id")
            ? { commentId: (el as HTMLSpanElement).getAttribute("data-comment-id") }
            : false,
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    // The renderHTML function is used to render the comment mark to the HTML.
    // We merge the provided HTMLAttributes with the options' HTMLAttributes.
    return [
      "span",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes),
      0,
    ];
  },

  // The onTransaction hook is called after every transaction.
  // We use this hook to check if the selection has changed and update the active comment.
  // This replaces the deprecated onSelectionUpdate hook.
  onTransaction() {
    const { selection } = this.editor.state;
    const { $from } = selection;
    const marks = $from.marks();

    if (!marks.length) {
      this.storage.activeCommentId = null;
      this.options.onCommentActivated(this.storage.activeCommentId);
      return;
    }

    const commentMark = this.editor.schema.marks.comment;
    const activeCommentMark = marks.find((mark) => mark.type === commentMark);
    const newCommentId = activeCommentMark?.attrs.commentId || null;

    if (newCommentId !== this.storage.activeCommentId) {
      this.storage.activeCommentId = newCommentId;
      this.options.onCommentActivated(this.storage.activeCommentId);
    }
  },

  addStorage() {
    return {
      activeCommentId: null,
    };
  },

  addCommands() {
    return {
      // The setComment command is used to add a comment mark to the selection.
      // In TipTap 3, we use the editor.chain() method to apply the mark.
      setComment:
        (commentId) =>
        ({ editor }) => {
          if (!commentId) return false;
          return editor.chain().setMark("comment", { commentId }).run();
        },
      // The unsetComment command is used to remove a comment mark from the document.
      // We now use a more efficient method to find and remove the mark.
      unsetComment:
        (commentId) =>
        ({ tr, editor }) => {
          if (!commentId) return false;

          const commentMarksWithRange: MarkWithRange[] = [];
          const commentMarkType = editor.schema.marks.comment;

          tr.doc.descendants((node, pos) => {
            const commentMark = node.marks.find(
              (mark) =>
                mark.type === commentMarkType &&
                mark.attrs.commentId === commentId
            );

            if (commentMark) {
              commentMarksWithRange.push({
                mark: commentMark,
                range: {
                  from: pos,
                  to: pos + node.nodeSize,
                },
              });
            }
          });

          commentMarksWithRange.forEach(({ range }) => {
            tr.removeMark(range.from, range.to, commentMarkType);
          });

          return true;
        },
    };
  },
});